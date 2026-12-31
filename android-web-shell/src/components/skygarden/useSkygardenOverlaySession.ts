import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameResultEnvelope } from '../../lib/gameResultCore';
import { verifySkygardenResult } from '../../lib/skygardenResultVerifier';
import { GardenSync } from './gardenSync';
import { SKYGARDEN_NPC_NEIGHBORS } from './skygardenCatalog';
import {
  fetchNeighborGarden,
  fetchNeighborsList,
  fetchPersistentGarden,
  fetchSkygardenRoom,
  leaveSkygardenRoom,
  normalizeServerSkygardenRoomState,
  requestSkygardenRematch,
  sendNeighborInteraction,
  sendPersistentGardenAction,
  sendSkygardenRoomAction,
  startSkygardenRoom,
  stripActorPrefix,
  submitSoloSkygardenSession,
  subscribeSkygardenRoomStream,
} from './skygardenApi';
import {
  applyCampaignStageAction,
  createCampaignStageRun,
  tickCampaignStageRun,
} from './skygardenCampaign';
import {
  advanceGarden,
  applyGardenAction,
  buildNpcGarden,
  cloneGardenState,
  interactNeighborLocal,
  loadLocalGardenWithSummary,
  saveLocalGarden,
  summarizeNeighbor,
} from './skygardenEngine';
import {
  applyLocalMatchAction,
  cloneMatch,
  createLocalMatch,
  finishLocalMatch,
  rankPlayers,
  tickLocalMatch,
} from './skygardenLocalMatch';
import { SKYGARDEN_LOCAL_SAVE_PREFIX } from './skygardenCore';
import type {
  CampaignRunState,
  OfflineCatchupSummary,
  SkygardenActionPayload,
  SkygardenActionResult,
  SkygardenNeighborSummary,
  SkygardenOverlayConfig,
  SkygardenOverlayScoreReport,
  SkygardenRoomLobby,
  SkygardenRoomSnapshot,
  SkygardenRoomState,
  SkygardenState,
} from './skygardenTypes';

const SAVE_EVERY_SEC = 15;

export type SkygardenCue = 'stage_star' | 'chest_open' | 'win' | 'harvest' | 'water' | 'enhance_fail';
export type ActOutcome = { ok: true; result: SkygardenActionResult } | { ok: false; error: string };

export function nowUnixSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function makeActionId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function queueKey(ownerId: string): string {
  return `${SKYGARDEN_LOCAL_SAVE_PREFIX}${ownerId}:queue`;
}

function loadQueue(ownerId: string): SkygardenActionPayload[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(queueKey(ownerId)) ?? '[]');
    return Array.isArray(list) ? list.filter((a) => a && typeof a.type === 'string') : [];
  } catch {
    return [];
  }
}

function saveQueue(ownerId: string, queue: SkygardenActionPayload[]): void {
  try {
    if (queue.length === 0) window.localStorage.removeItem(queueKey(ownerId));
    else window.localStorage.setItem(queueKey(ownerId), JSON.stringify(queue));
  } catch {
    // Storage can be full or blocked; the queue still works in memory.
  }
}

export function findSelfPlayer(
  rs: SkygardenRoomState,
  actorId: string | null,
  config: SkygardenOverlayConfig,
) {
  const mine = new Set(
    [actorId, config.myPlayerId, config.playerId].map(stripActorPrefix).filter(Boolean),
  );
  return rs.players.find(
    (p) => mine.has(stripActorPrefix(p.id)) || mine.has(stripActorPrefix(p.playerId)),
  );
}

type Sync<G> = GardenSync<G, SkygardenActionPayload, SkygardenActionResult>;

export function useSkygardenOverlaySession(params: {
  config: SkygardenOverlayConfig;
  showToast: (msg: string) => void;
  playCue: (cue: SkygardenCue) => void;
  onScoreUpdated?: (report: SkygardenOverlayScoreReport) => void;
  onClose: () => void;
  /** Continue in another room, for example a rematch. */
  onFollowRoom: (roomId: string) => void;
  /** Play the same local match again from the start. */
  onNewRound: () => void;
}) {
  const { config, showToast, playCue, onScoreUpdated, onClose, onFollowRoom, onNewRound } = params;
  const roomId = config.roomId;
  const isOnlineRoom = Boolean(roomId);
  const isZen = !isOnlineRoom && config.mode === 'zen_garden';
  const ownerId = config.playerId;

  const [nowSec, setNowSec] = useState(nowUnixSec);
  const [boot] = useState(() => {
    const ts = nowUnixSec();
    if (isZen) return { ...loadLocalGardenWithSummary(ownerId, config.playerName, ts), match: null };
    const match = isOnlineRoom
      ? config.initialState
        ? normalizeServerSkygardenRoomState(config.initialState)
        : null
      : createLocalMatch({
          matchId: `sg-solo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          mode: config.mode,
          playerId: ownerId,
          playerName: config.playerName,
          playerType: config.playerType,
          playerCount: config.maxPlayers,
          nowSec: ts,
        });
    return { garden: null, offlineSummary: null, match };
  });

  const [zenGarden, setZenGarden] = useState<SkygardenState | null>(boot.garden);
  const [match, setMatch] = useState<SkygardenRoomState | null>(boot.match);
  const [lobby, setLobby] = useState<SkygardenRoomLobby | null>(null);
  const [offlineSummary, setOfflineSummary] = useState<OfflineCatchupSummary | null>(boot.offlineSummary);
  const [campaignRun, setCampaignRunState] = useState<CampaignRunState | null>(null);
  const [campaignPrevStars, setCampaignPrevStars] = useState(0);
  const [neighbors, setNeighbors] = useState<SkygardenNeighborSummary[]>(() => {
    if (!isZen) return [];
    const ts = nowUnixSec();
    return SKYGARDEN_NPC_NEIGHBORS.map((n) => {
      const g = buildNpcGarden(n.targetId, ts);
      return g ? summarizeNeighbor(g, true, n.avatarSeed) : null;
    }).filter((x): x is SkygardenNeighborSummary => x !== null);
  });
  const [visitingNeighbor, setVisitingNeighbor] = useState<SkygardenState | null>(null);
  const [rematchOffered, setRematchOffered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [envelope, setEnvelope] = useState<GameResultEnvelope | null>(null);

  const actorRef = useRef<string | null>(config.myPlayerId ?? null);
  const matchRef = useRef(match);
  matchRef.current = match;
  const campaignRef = useRef<CampaignRunState | null>(null);
  const busyRef = useRef(false);
  const verifiedRef = useRef<unknown>(undefined);
  const reportedRef = useRef(false);
  // Read through a ref, so new callback identities never restart a connection.
  const outRef = useRef({ showToast, playCue, onScoreUpdated, onClose });
  outRef.current = { showToast, playCue, onScoreUpdated, onClose };

  const setCampaignRun = useCallback((run: CampaignRunState | null) => {
    campaignRef.current = run;
    setCampaignRunState(run);
  }, []);

  const say = {
    onRejected: (_: SkygardenActionPayload, error: string) => outRef.current.showToast(error),
    onCorrected: (_: SkygardenActionPayload, result: SkygardenActionResult) =>
      outRef.current.showToast(result.messageVi),
  };

  // The player's own garden. Only this one is saved, never a match or a campaign stage.
  const zenSyncRef = useRef<Sync<SkygardenState> | null>(null);
  if (isZen && !zenSyncRef.current && boot.garden) {
    zenSyncRef.current = new GardenSync(boot.garden, {
      clone: cloneGardenState,
      apply: applyGardenAction,
      advance: (g, now) => advanceGarden(g, g.lastTickSec, Math.max(now, g.lastTickSec)),
      seq: (g) => g.actionSeq,
      send: (action) => sendPersistentGardenAction(config, action),
      fetch: async () => {
        const garden = await fetchPersistentGarden(config);
        return garden ? { status: 'ok', garden } : { status: 'offline' };
      },
      onChange: setZenGarden,
      ...say,
      loadQueue: () => loadQueue(ownerId),
      saveQueue: (queue) => saveQueue(ownerId, queue),
    });
  }

  useEffect(() => {
    const sync = zenSyncRef.current;
    if (!sync) return;
    const save = () => saveLocalGarden(ownerId, sync.garden);
    const wake = () => sync.wake();
    const onVisibility = () => (document.hidden ? save() : wake());
    sync.start();
    let alive = true;
    void fetchNeighborsList(config).then((list) => {
      if (alive && list && list.length > 0) setNeighbors(list);
    });
    const timer = window.setInterval(save, SAVE_EVERY_SEC * 1000);
    window.addEventListener('online', wake);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      sync.stop();
      save();
      window.clearInterval(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // One connection per overlay: the parent remounts it for another room or player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online room: only the player's own garden is predicted, the rest comes from the server.
  const roomSyncRef = useRef<Sync<SkygardenRoomState> | null>(null);
  useEffect(() => {
    if (!roomId) return;
    let alive = true;
    const mine = (rs: SkygardenRoomState) => findSelfPlayer(rs, actorRef.current, config);
    let latest: SkygardenRoomState | null = null;

    const accept = (rs: SkygardenRoomState) => {
      latest = rs;
      if (roomSyncRef.current) {
        roomSyncRef.current.adopt(rs);
        return;
      }
      const sync: Sync<SkygardenRoomState> = new GardenSync(rs, {
        clone: cloneMatch,
        apply: (room, action, now) => {
          const garden = mine(room)?.garden;
          if (room.phase === 'finished' || !garden) {
            return { ok: false, error: 'Ván đấu Vườn Mây đã kết thúc' };
          }
          return applyGardenAction(garden, action, now);
        },
        advance: (room, now) => {
          const garden = mine(room)?.garden;
          const until = Math.min(now, room.endsAtSec ?? now);
          if (garden && room.phase !== 'finished' && until > garden.lastTickSec) {
            advanceGarden(garden, garden.lastTickSec, until);
          }
        },
        seq: (room) =>
          room.phase === 'finished' ? Number.MAX_SAFE_INTEGER : (mine(room)?.garden?.actionSeq ?? 0),
        send: async (action) => {
          const reply = await sendSkygardenRoomAction(config, action);
          if (reply.status === 'ok') latest = reply.garden;
          return reply;
        },
        fetch: async () => ({ status: 'ok', garden: latest ?? rs }),
        onChange: setMatch,
        ...say,
        loadQueue: () => [],
        saveQueue: () => undefined,
      });
      roomSyncRef.current = sync;
      sync.start();
      setMatch(rs);
    };

    const onSnapshot = (snap: SkygardenRoomSnapshot) => {
      if (!alive) return;
      if (snap.myActorId) actorRef.current = snap.myActorId;
      if (snap.verifiedResult) verifiedRef.current = snap.verifiedResult;
      setLobby(snap.lobby ?? null);
      if (snap.roomState) accept(snap.roomState);
    };

    if (boot.match) accept(boot.match);
    void fetchSkygardenRoom(config).then((snap) => snap && onSnapshot(snap));
    const unsubscribe = subscribeSkygardenRoomStream(config, {
      onSnapshot,
      onRematch: () => alive && setRematchOffered(true),
      onRoomClosed: (reason) => {
        outRef.current.showToast(reason === 'room_kicked' ? 'Bạn đã bị mời khỏi phòng' : 'Phòng đã đóng');
        outRef.current.onClose();
      },
    });
    return () => {
      alive = false;
      unsubscribe();
      roomSyncRef.current?.stop();
      roomSyncRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitCampaign = useCallback(
    (run: CampaignRunState) => {
      const sync = zenSyncRef.current;
      if (!sync || run.committed || run.phase !== 'finished') return;
      setCampaignPrevStars(sync.garden.campaign?.starsByStage[run.stageId] ?? 0);
      outRef.current.playCue('stage_star');
      if (run.earnedStars < 1) return;
      const res = sync.act({
        actionId: makeActionId(`camp-${run.stageId}`),
        type: 'complete_campaign_stage',
        stageId: run.stageId,
        stars: run.earnedStars,
        score: run.metrics.prosperityScore,
      });
      if (!res.ok) {
        outRef.current.showToast(res.error);
        return;
      }
      run.committed = true;
      saveLocalGarden(ownerId, sync.garden);
    },
    [ownerId],
  );

  const stepCampaign = useCallback(
    <T,>(change: (run: CampaignRunState) => T): T | null => {
      const prev = campaignRef.current;
      if (!prev || prev.phase === 'finished') return null;
      const next: CampaignRunState = {
        ...prev,
        garden: cloneGardenState(prev.garden),
        metrics: { ...prev.metrics },
      };
      const out = change(next);
      // The result is saved the moment the stage ends, so closing the game cannot lose it.
      if (next.phase === 'finished') commitCampaign(next);
      setCampaignRun(next);
      return out;
    },
    [commitCampaign, setCampaignRun],
  );

  const stepMatch = useCallback(<T,>(change: (m: SkygardenRoomState) => T): T | null => {
    const prev = matchRef.current;
    if (!prev || prev.phase === 'finished') return null;
    const next = cloneMatch(prev);
    const out = change(next);
    matchRef.current = next;
    setMatch(next);
    return out;
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const ts = nowUnixSec();
      setNowSec(ts);
      if (campaignRef.current) stepCampaign((run) => tickCampaignStageRun(run, ts));
      else if (isZen) zenSyncRef.current?.tick();
      else if (isOnlineRoom) {
        if (matchRef.current?.phase === 'playing') roomSyncRef.current?.tick();
      } else stepMatch((m) => tickLocalMatch(m, config.aiDifficulty, ts));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config.aiDifficulty, isOnlineRoom, isZen, stepCampaign, stepMatch]);

  const act = useCallback(
    (action: SkygardenActionPayload): ActOutcome => {
      const ts = nowUnixSec();
      const waiting: ActOutcome = { ok: false, error: 'Đang vào phòng, chờ một chút nhé' };
      if (campaignRef.current) {
        return (
          stepCampaign((run) => applyCampaignStageAction(run, action, ts)) ?? {
            ok: false,
            error: 'Màn chơi đã kết thúc',
          }
        );
      }
      if (isZen) {
        const sync = zenSyncRef.current;
        const res = sync?.act(action);
        if (sync && res?.ok) saveLocalGarden(ownerId, sync.garden);
        return res ?? waiting;
      }
      if (isOnlineRoom) return roomSyncRef.current?.act(action) ?? waiting;
      const me = matchRef.current?.players.find((p) => !p.isBot);
      return (
        (me && stepMatch((m) => applyLocalMatchAction(m, me.id, config.aiDifficulty, action, ts))) ?? {
          ok: false,
          error: 'Ván đấu Vườn Mây đã kết thúc',
        }
      );
    },
    [config.aiDifficulty, isOnlineRoom, isZen, ownerId, stepCampaign, stepMatch],
  );

  const startCampaignStage = useCallback(
    (stageId: string): CampaignRunState | null => {
      const home = zenSyncRef.current?.garden;
      const run = home ? createCampaignStageRun(stageId, home, nowUnixSec()) : null;
      if (run) setCampaignRun(run);
      return run;
    },
    [setCampaignRun],
  );

  const finishCampaignEarly = useCallback(() => {
    if ((campaignRef.current?.earnedStars ?? 0) < 1) {
      setCampaignRun(null);
      return;
    }
    stepCampaign((run) => {
      run.phase = 'finished';
    });
  }, [setCampaignRun, stepCampaign]);

  const finishMatchEarly = useCallback(() => {
    if (isOnlineRoom || isZen) return;
    stepMatch((m) => finishLocalMatch(m, nowUnixSec()));
  }, [isOnlineRoom, isZen, stepMatch]);

  const report = useCallback(
    (
      garden: SkygardenState,
      room: SkygardenRoomState | null,
      opts: { matchId: string; durationSec: number; seatId: string; verified: unknown; elo: number; online: boolean },
    ) => {
      const env = verifySkygardenResult(garden, {
        matchId: opts.matchId,
        durationSec: opts.durationSec,
        localActorId: opts.seatId,
        isOnline: opts.online,
        roomState: room,
        serverVerifiedResult: opts.verified,
      });
      const me = env.standings.find((s) => stripActorPrefix(s.playerId) === stripActorPrefix(opts.seatId));
      outRef.current.onScoreUpdated?.({
        game: 'skygarden',
        mode: garden.mode,
        won: env.outcome === 'win',
        isDraw: env.isDraw,
        myRank: me?.rank ?? 1,
        score: garden.prosperityScore,
        prosperityScore: garden.prosperityScore,
        totalHarvests: garden.stats.totalHarvests,
        rareHarvests: garden.stats.rareHarvests,
        hybridsBred: garden.stats.hybridsBred,
        airshipsLaunched: garden.stats.airshipsLaunched,
        eloDelta: opts.elo || me?.eloDelta || 0,
        isOfflineLocal: !opts.online,
        dedupeKey: env.dedupeKey,
        verifiedResult: env,
      });
      return env;
    },
    [],
  );

  // A finished match is reported exactly once.
  useEffect(() => {
    if (!match || match.phase !== 'finished' || reportedRef.current) return;
    const seat = findSelfPlayer(match, actorRef.current, config);
    if (!seat?.garden) return;
    reportedRef.current = true;
    const garden = seat.garden;
    outRef.current.playCue('win');
    const durationSec = Math.max(1, (match.lastTickSec ?? nowUnixSec()) - match.startedAtSec);
    const base = { matchId: match.matchId, durationSec, seatId: seat.id };
    if (isOnlineRoom) {
      setEnvelope(report(garden, match, { ...base, verified: verifiedRef.current, elo: 0, online: true }));
      return;
    }
    const won = match.mode === 'coop_beanstalk' ? match.coopWon : match.winnerId === seat.id;
    void submitSoloSkygardenSession(config, garden, durationSec, { matchId: match.matchId, won }).then((srv) =>
      setEnvelope(
        report(garden, match, {
          ...base,
          verified: srv?.verifiedResult,
          elo: srv?.eloDelta ?? 0,
          online: Boolean(srv),
        }),
      ),
    );
  }, [config, isOnlineRoom, match, report]);

  const runBusy = useCallback(async (job: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await job();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const saveZenScore = useCallback(
    () =>
      runBusy(async () => {
        const garden = zenSyncRef.current?.garden;
        if (!garden) return;
        const matchId = `sg-zen-${Date.now()}`;
        const durationSec = Math.max(10, garden.actionSeq * 6);
        const srv = await submitSoloSkygardenSession(config, garden, durationSec, {
          matchId,
          won: garden.prosperityScore >= 1200,
        });
        if (!srv) {
          showToast('Chưa gửi được lên bảng xếp hạng. Vườn của bạn vẫn được lưu trên máy.');
          return;
        }
        report(garden, null, {
          matchId,
          durationSec,
          seatId: ownerId,
          verified: srv.verifiedResult,
          elo: srv.eloDelta ?? 0,
          online: true,
        });
        playCue('win');
        showToast(`Đã lưu ${garden.prosperityScore.toLocaleString('vi-VN')} điểm lên bảng xếp hạng!`);
      }),
    [config, ownerId, playCue, report, runBusy, showToast],
  );

  const visitNeighbor = useCallback(
    async (targetId: string): Promise<boolean> => {
      let found = false;
      await runBusy(async () => {
        const srv = zenSyncRef.current?.online ? await fetchNeighborGarden(config, targetId) : null;
        const garden = srv ?? buildNpcGarden(targetId, nowUnixSec());
        if (!garden) {
          showToast('Chưa ghé được khu vườn này, thử lại sau nhé');
          return;
        }
        setVisitingNeighbor(garden);
        found = true;
      });
      return found;
    },
    [config, runBusy, showToast],
  );

  const interactNeighbor = useCallback(
    (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) =>
      runBusy(async () => {
        const sync = zenSyncRef.current;
        if (!visitingNeighbor || !sync) return;
        const payload = { actionId: makeActionId(`nb-${action}`), action, plotIndex };
        const tell = (r: { success: boolean; messageVi: string }) => {
          showToast(r.messageVi);
          playCue(!r.success ? 'enhance_fail' : action === 'steal' ? 'harvest' : 'water');
        };
        if (sync.online) {
          const srv = await sendNeighborInteraction(config, visitingNeighbor.ownerId, payload);
          if (srv?.result) {
            if (srv.visitor) sync.adopt(srv.visitor);
            if (srv.target) setVisitingNeighbor(srv.target);
            tell(srv.result);
            return;
          }
        }
        const visitor = cloneGardenState(sync.garden);
        const target = cloneGardenState(visitingNeighbor);
        const local = interactNeighborLocal(visitor, target, payload, nowUnixSec());
        if (!local.ok) {
          showToast(local.error);
          return;
        }
        sync.replaceLocal(visitor);
        saveLocalGarden(ownerId, visitor);
        setVisitingNeighbor(target);
        tell(local.result);
      }),
    [config, ownerId, playCue, runBusy, showToast, visitingNeighbor],
  );

  const rematch = useCallback(
    () =>
      runBusy(async () => {
        if (!isOnlineRoom) {
          onNewRound();
          return;
        }
        const nextId = await requestSkygardenRematch(config);
        if (nextId) onFollowRoom(nextId);
        else showToast('Chưa tạo được ván mới, thử lại nhé');
      }),
    [config, isOnlineRoom, onFollowRoom, onNewRound, runBusy, showToast],
  );

  const startRoom = useCallback(
    () =>
      runBusy(async () => {
        const snap = await startSkygardenRoom(config);
        if (!snap) showToast('Chưa bắt đầu được, thử lại nhé');
      }),
    [config, runBusy, showToast],
  );

  const exit = useCallback(() => {
    if (isOnlineRoom) void leaveSkygardenRoom(config);
    onClose();
  }, [config, isOnlineRoom, onClose]);

  const self = useMemo(
    () => (match ? findSelfPlayer(match, actorRef.current, config) : undefined),
    [config, match],
  );
  const garden = campaignRun?.garden ?? (isZen ? zenGarden : self?.garden) ?? null;
  const endsAtSec = campaignRun?.endsAtSec ?? match?.endsAtSec;

  return {
    isZen,
    isOnlineRoom,
    nowSec,
    garden,
    match,
    selfId: self?.id ?? null,
    ranking: match ? rankPlayers(match) : [],
    lobby,
    remainingSec: endsAtSec ? Math.max(0, endsAtSec - nowSec) : (match?.remainingSec ?? 0),
    offlineSummary,
    setOfflineSummary,
    campaignRun,
    setCampaignRun,
    campaignPrevStars,
    startCampaignStage,
    finishCampaignEarly,
    finishMatchEarly,
    neighbors,
    visitingNeighbor,
    setVisitingNeighbor,
    busy,
    envelope,
    act,
    saveZenScore,
    visitNeighbor,
    interactNeighbor,
    rematch,
    rematchOffered,
    startRoom,
    exit,
  };
}
