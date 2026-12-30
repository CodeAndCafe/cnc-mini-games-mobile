import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import type {
  BauCuaOverlayConfig,
  BauCuaOverlayScoreReport,
} from '../components/baucua/baucuaTypes';
import type {
  BoardOverlayConfig,
  BoardOverlayScoreReport,
} from '../components/board/boardTypes';
import type {
  GunnyLaunchConfig,
  GunnyScoreReport,
} from '../components/gunny/gunnyTypes';
import type {
  LudoOverlayConfig,
  LudoOverlayScoreReport,
} from '../components/ludo/ludoTypes';
import type {
  MonopolyLaunchConfig,
  MonopolyScoreReport,
} from '../components/monopoly/monopolyTypes';
import type {
  SkygardenOverlayConfig,
  SkygardenOverlayScoreReport,
} from '../components/skygarden/skygardenTypes';
import type {
  BomberOverlayConfig,
  BomberOverlayScoreReport,
  KittensOverlayConfig,
  KittensOverlayScoreReport,
  UnoOverlayConfig,
  UnoOverlayScoreReport,
} from './overlayConfigParsers';

export {
  KITTENS_MAX_PLAYERS,
  KITTENS_MIN_PLAYERS,
  parseBomberOverlayConfig,
  parseKittensOverlayConfig,
  parseUnoOverlayConfig,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberMapId,
  type BomberOverlayConfig,
  type BomberOverlayMode,
  type BomberOverlayScoreReport,
  type KittensOverlayAiDifficulty,
  type KittensOverlayAvatarId,
  type KittensOverlayConfig,
  type KittensOverlayMode,
  type KittensOverlayPlayerCount,
  type KittensOverlayScoreReport,
  type KittensOverlayTableThemeId,
  type KittensOverlayTurnTimeoutSec,
  type UnoOverlayAiDifficulty,
  type UnoOverlayAvatarId,
  type UnoOverlayConfig,
  type UnoOverlayMode,
  type UnoOverlayRulesConfig,
  type UnoOverlayScoreReport,
  type UnoOverlayTableThemeId,
  type UnoOverlayTargetScore,
  type UnoOverlayTurnTimeoutSec,
} from './overlayConfigParsers';

export interface UseMinigameOverlayStateParams {
  lynxViewRef: MutableRefObject<LynxViewElement | null>;
  syncCanGoBackRef: MutableRefObject<() => void>;
}

export function useMinigameOverlayState({
  lynxViewRef,
  syncCanGoBackRef,
}: UseMinigameOverlayStateParams) {
  const [monopolyConfig, setMonopolyConfig] = useState<MonopolyLaunchConfig | null>(null);
  const [gunnyConfig, setGunnyConfig] = useState<GunnyLaunchConfig | null>(null);
  const [unoConfig, setUnoConfig] = useState<UnoOverlayConfig | null>(null);
  const [kittensConfig, setKittensConfig] = useState<KittensOverlayConfig | null>(null);
  const [bomberConfig, setBomberConfig] = useState<BomberOverlayConfig | null>(null);
  const [ludoConfig, setLudoConfig] = useState<LudoOverlayConfig | null>(null);
  const [baucuaConfig, setBaucuaConfig] = useState<BauCuaOverlayConfig | null>(null);
  const [skygardenConfig, setSkygardenConfig] = useState<SkygardenOverlayConfig | null>(null);
  const [boardConfig, setBoardConfig] = useState<BoardOverlayConfig | null>(null);

  const monopolyConfigRef = useRef<MonopolyLaunchConfig | null>(monopolyConfig);
  monopolyConfigRef.current = monopolyConfig;
  const monopolyBackHandlerRef = useRef<(() => boolean) | null>(null);

  const gunnyConfigRef = useRef<GunnyLaunchConfig | null>(gunnyConfig);
  gunnyConfigRef.current = gunnyConfig;
  const gunnyBackHandlerRef = useRef<(() => boolean) | null>(null);

  const unoConfigRef = useRef<UnoOverlayConfig | null>(unoConfig);
  unoConfigRef.current = unoConfig;
  const unoBackHandlerRef = useRef<(() => boolean) | null>(null);

  const kittensConfigRef = useRef<KittensOverlayConfig | null>(kittensConfig);
  kittensConfigRef.current = kittensConfig;
  const kittensBackHandlerRef = useRef<(() => boolean) | null>(null);

  const bomberConfigRef = useRef<BomberOverlayConfig | null>(bomberConfig);
  bomberConfigRef.current = bomberConfig;
  const bomberBackHandlerRef = useRef<(() => boolean) | null>(null);

  const ludoConfigRef = useRef<LudoOverlayConfig | null>(ludoConfig);
  ludoConfigRef.current = ludoConfig;
  const ludoBackHandlerRef = useRef<(() => boolean) | null>(null);

  const baucuaConfigRef = useRef<BauCuaOverlayConfig | null>(baucuaConfig);
  baucuaConfigRef.current = baucuaConfig;
  const baucuaBackHandlerRef = useRef<(() => boolean) | null>(null);

  const skygardenConfigRef = useRef<SkygardenOverlayConfig | null>(skygardenConfig);
  skygardenConfigRef.current = skygardenConfig;
  const skygardenBackHandlerRef = useRef<(() => boolean) | null>(null);

  const boardConfigRef = useRef<BoardOverlayConfig | null>(boardConfig);
  boardConfigRef.current = boardConfig;
  const boardBackHandlerRef = useRef<(() => boolean) | null>(null);

  const handleCloseMonopoly = useCallback(() => {
    monopolyConfigRef.current = null;
    setMonopolyConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'monopoly' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleMonopolyScoreUpdated = useCallback(
    (report: MonopolyScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'monopoly' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseGunny = useCallback(() => {
    gunnyConfigRef.current = null;
    setGunnyConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'gunny' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleGunnyScoreUpdated = useCallback(
    (report: GunnyScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'gunny' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseUno = useCallback(() => {
    unoConfigRef.current = null;
    setUnoConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'uno' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleUnoScoreUpdated = useCallback(
    (report: UnoOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'uno' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseKittens = useCallback(() => {
    kittensConfigRef.current = null;
    setKittensConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'kittens' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleKittensScoreUpdated = useCallback(
    (report: KittensOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'kittens' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseBomber = useCallback(() => {
    bomberConfigRef.current = null;
    setBomberConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'bomber' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleBomberScoreUpdated = useCallback(
    (report: BomberOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'bomber' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseLudo = useCallback(() => {
    ludoConfigRef.current = null;
    setLudoConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'ludo' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleLudoScoreUpdated = useCallback(
    (report: LudoOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'ludo' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseBaucua = useCallback(() => {
    baucuaConfigRef.current = null;
    setBaucuaConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'baucua' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleBaucuaScoreUpdated = useCallback(
    (report: BauCuaOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'baucua' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseSkygarden = useCallback(() => {
    skygardenConfigRef.current = null;
    setSkygardenConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'skygarden' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleSkygardenScoreUpdated = useCallback(
    (report: SkygardenOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'skygarden' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseBoard = useCallback(() => {
    const closingGame = boardConfigRef.current?.game ?? 'chess';
    boardConfigRef.current = null;
    setBoardConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: closingGame }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleBoardScoreUpdated = useCallback(
    (report: BoardOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: report.game } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const isAnyOverlayActive = useCallback(
    (): boolean =>
      Boolean(
        monopolyConfigRef.current ||
          gunnyConfigRef.current ||
          unoConfigRef.current ||
          kittensConfigRef.current ||
          bomberConfigRef.current ||
          ludoConfigRef.current ||
          baucuaConfigRef.current ||
          skygardenConfigRef.current ||
          boardConfigRef.current,
      ),
    [],
  );

  const handleMinigameBack = useCallback((): boolean => {
    if (boardConfigRef.current) {
      if (!boardBackHandlerRef.current?.()) {
        handleCloseBoard();
      }
      return true;
    }
    if (skygardenConfigRef.current) {
      if (!skygardenBackHandlerRef.current?.()) {
        handleCloseSkygarden();
      }
      return true;
    }
    if (baucuaConfigRef.current) {
      if (!baucuaBackHandlerRef.current?.()) {
        handleCloseBaucua();
      }
      return true;
    }
    if (ludoConfigRef.current) {
      if (!ludoBackHandlerRef.current?.()) {
        handleCloseLudo();
      }
      return true;
    }
    if (bomberConfigRef.current) {
      if (!bomberBackHandlerRef.current?.()) {
        handleCloseBomber();
      }
      return true;
    }
    if (kittensConfigRef.current) {
      if (!kittensBackHandlerRef.current?.()) {
        handleCloseKittens();
      }
      return true;
    }
    if (unoConfigRef.current) {
      if (!unoBackHandlerRef.current?.()) {
        handleCloseUno();
      }
      return true;
    }
    if (gunnyConfigRef.current) {
      if (!gunnyBackHandlerRef.current?.()) {
        handleCloseGunny();
      }
      return true;
    }
    if (monopolyConfigRef.current) {
      if (!monopolyBackHandlerRef.current?.()) {
        handleCloseMonopoly();
      }
      return true;
    }
    return false;
  }, [
    handleCloseBaucua,
    handleCloseBoard,
    handleCloseBomber,
    handleCloseGunny,
    handleCloseKittens,
    handleCloseLudo,
    handleCloseMonopoly,
    handleCloseSkygarden,
    handleCloseUno,
  ]);

  const hasActiveOverlay = Boolean(
    monopolyConfig ||
      gunnyConfig ||
      unoConfig ||
      kittensConfig ||
      bomberConfig ||
      ludoConfig ||
      baucuaConfig ||
      skygardenConfig ||
      boardConfig,
  );

  return {
    monopolyConfig,
    setMonopolyConfig,
    monopolyConfigRef,
    monopolyBackHandlerRef,
    gunnyConfig,
    setGunnyConfig,
    gunnyConfigRef,
    gunnyBackHandlerRef,
    unoConfig,
    setUnoConfig,
    unoConfigRef,
    unoBackHandlerRef,
    kittensConfig,
    setKittensConfig,
    kittensConfigRef,
    kittensBackHandlerRef,
    bomberConfig,
    setBomberConfig,
    bomberConfigRef,
    bomberBackHandlerRef,
    ludoConfig,
    setLudoConfig,
    ludoConfigRef,
    ludoBackHandlerRef,
    baucuaConfig,
    setBaucuaConfig,
    baucuaConfigRef,
    baucuaBackHandlerRef,
    skygardenConfig,
    setSkygardenConfig,
    skygardenConfigRef,
    skygardenBackHandlerRef,
    boardConfig,
    setBoardConfig,
    boardConfigRef,
    boardBackHandlerRef,
    hasActiveOverlay,
    isAnyOverlayActive,
    handleCloseMonopoly,
    handleMonopolyScoreUpdated,
    handleCloseGunny,
    handleGunnyScoreUpdated,
    handleCloseUno,
    handleUnoScoreUpdated,
    handleCloseKittens,
    handleKittensScoreUpdated,
    handleCloseBomber,
    handleBomberScoreUpdated,
    handleCloseLudo,
    handleLudoScoreUpdated,
    handleCloseBaucua,
    handleBaucuaScoreUpdated,
    handleCloseSkygarden,
    handleSkygardenScoreUpdated,
    handleCloseBoard,
    handleBoardScoreUpdated,
    handleMinigameBack,
  };
}
