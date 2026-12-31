import { useCallback, useEffect, useRef, useState } from 'react';
import { verifySkygardenResult } from '../../lib/skygardenResultVerifier';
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
  submitSoloSkygardenSession,
  subscribeSkygardenRoomStream,
} from './skygardenApi';
import { playSkygardenSound } from './skygardenAudio';
import { commitCampaignStageCompletion, tickCampaignStageRun } from './skygardenCampaign';
import {
  advanceGarden,
  buildNpcGarden,
  cloneGardenState,
  createNewGarden,
  interactNeighborLocal,
  loadLocalGardenWithSummary,
  saveLocalGarden,
  seedFromString,
  summarizeNeighbor,
} from './skygardenEngine';
import {
  SKYGARDEN_DEFAULT_MATCH_SEC,
  type CampaignRunState,
  type OfflineCatchupSummary,
  type SkygardenNeighborSummary,
  type SkygardenOverlayConfig,
  type SkygardenOverlayScoreReport,
  type SkygardenRoomState,
  type SkygardenState,
} from './skygardenTypes';

export function nowUnixSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function makeActionId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function stripActorPrefix(id: string | null | undefined): string {
  return (id ?? '').replace(/^(user|guest):/i, '').trim();
}

export function findSelfRoomPlayer(
  rs: SkygardenRoomState,
  activeActorId: string | null,
  config: SkygardenOverlayConfig,
) {
  const rawTargets = [activeActorId, config.myPlayerId, config.playerId]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  const strippedTargets = new Set(rawTargets.map(stripActorPrefix));
  return rs.players.find(
    (p) =>
      rawTargets.includes(p.id) ||
      (p.playerId !== null && rawTargets.includes(p.playerId)) ||
      strippedTargets.has(stripActorPrefix(p.id)) ||
      (p.playerId !== null && strippedTargets.has(stripActorPrefix(p.playerId))),
  );
}

export function useSkygardenOverlaySession(params: {
  config: SkygardenOverlayConfig;
  muted: boolean;
  showToast: (msg: string) => void;
  onScoreUpdated?: (report: SkygardenOverlayScoreReport) => void;
  onClose: () => void;
  onResetSelection: () => void;
}) {
  const { config, muted, showToast, onScoreUpdated, onClose, onResetSelection } = params;
  const isOnlineRoom = Boolean(config.roomId);
  const isTimedMode = config.mode === 'harvest_festival' || config.mode === 'coop_beanstalk';

  const [roomState, setRoomState] = useState<SkygardenRoomState | null>(() =>
    config.initialState ? normalizeServerSkygardenRoomState(config.initialState) : null,
  );
  const initLocalRef = useRef<{
    garden: SkygardenState;
    offlineSummary: OfflineCatchupSummary | null;
  } | null>(null);
  if (!initLocalRef.current) {
    const initialRoom = config.initialState
      ? normalizeServerSkygardenRoomState(config.initialState)
      : null;
    const initialSelf = initialRoom
      ? findSelfRoomPlayer(initialRoom, config.myPlayerId ?? null, config)
      : undefined;
    const ts = nowUnixSec();
    if (initialSelf?.garden) {
      initLocalRef.current = { garden: initialSelf.garden, offlineSummary: null };
    } else if (config.mode === 'zen_garden' && !config.roomId) {
      initLocalRef.current = loadLocalGardenWithSummary(config.playerId, config.playerName, ts);
    } else {
      initLocalRef.current = {
        garden: createNewGarden(
          config.playerId,
          config.playerName,
          config.mode,
          seedFromString(`${config.playerId}:${config.roomId ?? ts}`),
          ts,
        ),
        offlineSummary: null,
      };
    }
  }

  const [garden, setGarden] = useState<SkygardenState>(initLocalRef.current.garden);
  const [offlineSummary, setOfflineSummary] = useState<OfflineCatchupSummary | null>(
    initLocalRef.current.offlineSummary,
  );
  const [campaignRun, setCampaignRun] = useState<CampaignRunState | null>(null);
  const [neighbors, setNeighbors] = useState<SkygardenNeighborSummary[]>(() => {
    const ts = nowUnixSec();
    return SKYGARDEN_NPC_NEIGHBORS.map((n) => {
      const g = buildNpcGarden(n.targetId, ts);
      return g ? summarizeNeighbor(g, true, n.avatarSeed) : null;
    }).filter((x): x is SkygardenNeighborSummary => x !== null);
  });
  const [visitingNeighbor, setVisitingNeighbor] = useState<SkygardenState | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(
    () => roomState?.remainingSec ?? SKYGARDEN_DEFAULT_MATCH_SEC,
  );
  const [sessionFinished, setSessionFinished] = useState<boolean>(false);
  const [submittingScore, setSubmittingScore] = useState<boolean>(false);
  const [rematchKey, setRematchKey] = useState<number>(0);

  const startedAtSecRef = useRef<number>(nowUnixSec());
  const reportedKeyRef = useRef<string>('');
  const gardenRef = useRef<SkygardenState>(garden);
  gardenRef.current = garden;
  const campaignRunRef = useRef<CampaignRunState | null>(campaignRun);
  campaignRunRef.current = campaignRun;
  const roomStateRef = useRef<SkygardenRoomState | null>(roomState);
  roomStateRef.current = roomState;
  const serverActorIdRef = useRef<string | null>(config.myPlayerId ?? null);

  useEffect(() => {
    let cancelled = false;
    if (config.mode === 'zen_garden' && !isOnlineRoom) {
      void fetchPersistentGarden(config).then((srv) => {
        if (!cancelled && srv) {
          setGarden(srv);
          saveLocalGarden(config.playerId, srv);
        }
      });
    }
    void fetchNeighborsList(config).then((list) => {
      if (!cancelled && list && list.length > 0) setNeighbors(list);
    });
    return () => {
      cancelled = true;
    };
  }, [config, isOnlineRoom]);

  useEffect(() => {
    if (!config.roomId) return;
    let cancelled = false;
    const applySnap = (rs: SkygardenRoomState | null, myActorId?: string | null) => {
      if (myActorId) serverActorIdRef.current = myActorId;
      if (!rs || cancelled) return;
      setRoomState(rs);
      setRemainingSec(rs.remainingSec);
      const mine = findSelfRoomPlayer(rs, serverActorIdRef.current, config);
      if (mine?.garden) setGarden(mine.garden);
      if (rs.phase === 'finished') setSessionFinished(true);
    };
    void fetchSkygardenRoom(config).then((snap) =>
      applySnap(snap?.roomState ?? null, snap?.myActorId),
    );
    const unsub = subscribeSkygardenRoomStream(config, {
      onSnapshot: (snap) => applySnap(snap.roomState, snap.myActorId),
      onRoomClosed: (reason) => {
        showToast(reason === 'room_kicked' ? 'Bạn đã bị mời khỏi phòng' : 'Phòng đã đóng');
        onClose();
      },
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [config, onClose, showToast]);

  useEffect(() => {
    if (sessionFinished) return;
    const timer = window.setInterval(() => {
      const ts = nowUnixSec();
      if (campaignRunRef.current && campaignRunRef.current.phase === 'playing') {
        setCampaignRun((prev) => {
          if (!prev || prev.phase === 'finished') return prev;
          const copy: CampaignRunState = {
            ...prev,
            garden: cloneGardenState(prev.garden),
            metrics: { ...prev.metrics },
          };
          const finishedNow = tickCampaignStageRun(copy, ts);
          if (finishedNow && copy.earnedStars >= 1 && !copy.committed) {
            const base = cloneGardenState(gardenRef.current);
            const cRes = commitCampaignStageCompletion(base, copy, ts);
            if (cRes.ok) {
              setGarden(base);
              saveLocalGarden(config.playerId, base);
              playSkygardenSound('stage_star', muted);
            }
          }
          return copy;
        });
        return;
      }

      setGarden((prev) => {
        const next = cloneGardenState(prev);
        advanceGarden(next, next.lastTickSec, ts);
        if (config.mode === 'zen_garden' && !isOnlineRoom) {
          saveLocalGarden(config.playerId, next);
        }
        return next;
      });
      if (isTimedMode) {
        if (isOnlineRoom) {
          const endsAt = roomStateRef.current?.endsAtSec ?? 0;
          setRemainingSec((prev) => (endsAt > 0 ? Math.max(0, endsAt - ts) : Math.max(0, prev - 1)));
        } else {
          setRemainingSec((prev) => {
            if (prev <= 1) {
              setSessionFinished(true);
              return 0;
            }
            return prev - 1;
          });
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config.mode, config.playerId, isOnlineRoom, isTimedMode, muted, sessionFinished]);

  const handleSubmitSession = useCallback(async () => {
    if (submittingScore) return;
    setSubmittingScore(true);
    try {
      const g = gardenRef.current;
      const dur = Math.max(5, nowUnixSec() - startedAtSecRef.current);
      const srv = !isOnlineRoom ? await submitSoloSkygardenSession(config, g, dur) : null;
      const selfActorId = serverActorIdRef.current ?? config.myPlayerId ?? config.playerId;
      const verified = verifySkygardenResult(g, {
        matchId: roomState?.matchId ?? `sg-solo-${startedAtSecRef.current}`,
        durationSec: dur,
        localActorId: selfActorId,
        isOnline: Boolean(srv || isOnlineRoom),
        roomState,
        rematchKey,
        serverVerifiedResult: srv?.verifiedResult,
      });
      if (reportedKeyRef.current !== verified.dedupeKey) {
        reportedKeyRef.current = verified.dedupeKey;
        const selfStripped = stripActorPrefix(selfActorId);
        onScoreUpdated?.({
          game: 'skygarden',
          mode: g.mode,
          won: verified.outcome === 'win',
          isDraw: verified.isDraw,
          myRank:
            verified.standings.find(
              (s) =>
                s.playerId === selfActorId ||
                stripActorPrefix(s.playerId) === selfStripped,
            )?.rank ?? 1,
          score: g.prosperityScore,
          prosperityScore: g.prosperityScore,
          totalHarvests: g.stats.totalHarvests,
          rareHarvests: g.stats.rareHarvests,
          hybridsBred: g.stats.hybridsBred,
          airshipsLaunched: g.stats.airshipsLaunched,
          eloDelta: srv?.eloDelta ?? verified.standings[0]?.eloDelta ?? 0,
          isOfflineLocal: !srv && !isOnlineRoom,
          dedupeKey: verified.dedupeKey,
          verifiedResult: verified,
        });
      }
      playSkygardenSound('win', muted);
      showToast(`Đã lưu Thịnh Vượng ${g.prosperityScore.toLocaleString('en-US')} lên BXH!`);
    } finally {
      setSubmittingScore(false);
    }
  }, [config, isOnlineRoom, muted, onScoreUpdated, rematchKey, roomState, showToast, submittingScore]);

  useEffect(() => {
    if (sessionFinished) void handleSubmitSession();
  }, [handleSubmitSession, sessionFinished]);

  const handleVisitNeighbor = useCallback(
    async (targetId: string) => {
      const srv = await fetchNeighborGarden(config, targetId);
      const nb = srv ?? buildNpcGarden(targetId, nowUnixSec());
      if (nb) {
        setVisitingNeighbor(nb);
        onResetSelection();
        showToast(`Đang ghé thăm vườn ${nb.ownerName}`);
      }
    },
    [config, onResetSelection, showToast],
  );

  const handleNeighborInteract = useCallback(
    async (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) => {
      if (!visitingNeighbor) return;
      const payload = { actionId: makeActionId(`nb-${action}`), action, plotIndex };
      const srv = await sendNeighborInteraction(config, visitingNeighbor.ownerId, payload);
      if (srv?.visitor && srv?.target) {
        setGarden(srv.visitor);
        setVisitingNeighbor(srv.target);
        if (srv.result?.messageVi) showToast(srv.result.messageVi);
        return;
      }
      const visCopy = cloneGardenState(gardenRef.current);
      const tgtCopy = cloneGardenState(visitingNeighbor);
      const local = interactNeighborLocal(visCopy, tgtCopy, payload, nowUnixSec());
      if (!local.ok) {
        showToast(local.error);
        return;
      }
      setGarden(visCopy);
      setVisitingNeighbor(tgtCopy);
      saveLocalGarden(config.playerId, visCopy);
      showToast(local.result.messageVi);
      playSkygardenSound(
        action === 'steal' ? (local.result.success ? 'harvest' : 'enhance_fail') : 'water',
        muted,
      );
    },
    [config, muted, showToast, visitingNeighbor],
  );

  const handleRematch = useCallback(async () => {
    if (isOnlineRoom) {
      const snap = await requestSkygardenRematch(config);
      if (snap?.myActorId) serverActorIdRef.current = snap.myActorId;
      if (snap?.roomState) {
        setRoomState(snap.roomState);
        setRemainingSec(snap.roomState.remainingSec);
        const mine = findSelfRoomPlayer(snap.roomState, serverActorIdRef.current, config);
        if (mine?.garden) setGarden(mine.garden);
        setSessionFinished(false);
        setRematchKey((k) => k + 1);
        return;
      }
    }
    const ts = nowUnixSec();
    startedAtSecRef.current = ts;
    setGarden(
      createNewGarden(
        config.playerId,
        config.playerName,
        config.mode,
        seedFromString(`${config.playerId}:${ts}`),
        ts,
      ),
    );
    setRemainingSec(SKYGARDEN_DEFAULT_MATCH_SEC);
    setSessionFinished(false);
    setRematchKey((k) => k + 1);
  }, [config, isOnlineRoom]);

  const handleExit = useCallback(() => {
    if (isOnlineRoom) void leaveSkygardenRoom(config);
    onClose();
  }, [config, isOnlineRoom, onClose]);

  return {
    isOnlineRoom,
    isTimedMode,
    roomState,
    setRoomState,
    garden,
    setGarden,
    gardenRef,
    offlineSummary,
    setOfflineSummary,
    campaignRun,
    setCampaignRun,
    campaignRunRef,
    neighbors,
    visitingNeighbor,
    setVisitingNeighbor,
    remainingSec,
    setRemainingSec,
    sessionFinished,
    submittingScore,
    serverActorIdRef,
    handleSubmitSession,
    handleVisitNeighbor,
    handleNeighborInteract,
    handleRematch,
    handleExit,
  };
}
