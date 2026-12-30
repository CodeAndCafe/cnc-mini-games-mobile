import { lazy, Suspense, type MutableRefObject } from 'react';
import type {
  BauCuaOverlayConfig,
  BauCuaOverlayScoreReport,
} from './baucua/baucuaTypes';
import type {
  BoardOverlayConfig,
  BoardOverlayScoreReport,
} from './board/boardTypes';
import type {
  GunnyLaunchConfig,
  GunnyScoreReport,
} from './gunny/gunnyTypes';
import type {
  LudoOverlayConfig,
  LudoOverlayScoreReport,
} from './ludo/ludoTypes';
import type {
  MonopolyLaunchConfig,
  MonopolyScoreReport,
} from './monopoly/monopolyTypes';
import type {
  SkygardenOverlayConfig,
  SkygardenOverlayScoreReport,
} from './skygarden/skygardenTypes';
import type {
  BomberOverlayConfig,
  BomberOverlayScoreReport,
  KittensOverlayConfig,
  KittensOverlayScoreReport,
  UnoOverlayConfig,
  UnoOverlayScoreReport,
} from '../shell/useMinigameOverlayState';

const MonopolyGameOverlay = lazy(() => import('./monopoly/MonopolyGameOverlay'));
const GunnyGameOverlay = lazy(
  () => import(/* webpackChunkName: "gunny-game" */ './gunny/GunnyGameOverlay'),
);
const UnoGameOverlay = lazy(
  () => import(/* webpackChunkName: "uno-game" */ './uno/UnoGameOverlay'),
);
const KittensGameOverlay = lazy(
  () => import(/* webpackChunkName: "kittens-game" */ './kittens/KittensGameOverlay'),
);
const BomberGameOverlay = lazy(
  () => import(/* webpackChunkName: "bomber-game" */ './bomber/BomberGameOverlay'),
);
const LudoGameOverlay = lazy(
  () => import(/* webpackChunkName: "ludo-game" */ './ludo/LudoGameOverlay'),
);
const BauCuaGameOverlay = lazy(
  () => import(/* webpackChunkName: "baucua-game" */ './baucua/BauCuaGameOverlay'),
);
const SkygardenGameOverlay = lazy(
  () => import(/* webpackChunkName: "skygarden-game" */ './skygarden/SkygardenGameOverlay'),
);
const BoardGameOverlay = lazy(
  () => import(/* webpackChunkName: "board-game" */ './board/BoardGameOverlay'),
);

export interface MinigameOverlayHostProps {
  containerMode: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  monopolyConfig: MonopolyLaunchConfig | null;
  monopolyBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onMonopolyScoreUpdated: (report: MonopolyScoreReport) => void;
  onCloseMonopoly: () => void;
  gunnyConfig: GunnyLaunchConfig | null;
  gunnyBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onGunnyScoreUpdated: (report: GunnyScoreReport) => void;
  onCloseGunny: () => void;
  unoConfig: UnoOverlayConfig | null;
  unoBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onUnoScoreUpdated: (report: UnoOverlayScoreReport) => void;
  onCloseUno: () => void;
  kittensConfig: KittensOverlayConfig | null;
  kittensBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onKittensScoreUpdated: (report: KittensOverlayScoreReport) => void;
  onCloseKittens: () => void;
  bomberConfig: BomberOverlayConfig | null;
  bomberBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onBomberScoreUpdated: (report: BomberOverlayScoreReport) => void;
  onCloseBomber: () => void;
  ludoConfig: LudoOverlayConfig | null;
  ludoBackHandlerRef: MutableRefObject<(() => boolean) | null>;
  onLudoScoreUpdated: (report: LudoOverlayScoreReport) => void;
  onCloseLudo: () => void;
  baucuaConfig?: BauCuaOverlayConfig | null;
  baucuaBackHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onBaucuaScoreUpdated?: (report: BauCuaOverlayScoreReport) => void;
  onCloseBaucua?: () => void;
  skygardenConfig?: SkygardenOverlayConfig | null;
  skygardenBackHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onSkygardenScoreUpdated?: (report: SkygardenOverlayScoreReport) => void;
  onCloseSkygarden?: () => void;
  boardConfig?: BoardOverlayConfig | null;
  boardBackHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onBoardScoreUpdated?: (report: BoardOverlayScoreReport) => void;
  onCloseBoard?: () => void;
}

/**
 * Shared lazy-loaded overlay host for all 8 playable React 19 mini-games,
 * mounted identically by both `android-web-shell` and `web-preview`.
 */
export function MinigameOverlayHost({
  containerMode,
  safeAreaTop,
  safeAreaBottom,
  monopolyConfig,
  monopolyBackHandlerRef,
  onMonopolyScoreUpdated,
  onCloseMonopoly,
  gunnyConfig,
  gunnyBackHandlerRef,
  onGunnyScoreUpdated,
  onCloseGunny,
  unoConfig,
  unoBackHandlerRef,
  onUnoScoreUpdated,
  onCloseUno,
  kittensConfig,
  kittensBackHandlerRef,
  onKittensScoreUpdated,
  onCloseKittens,
  bomberConfig,
  bomberBackHandlerRef,
  onBomberScoreUpdated,
  onCloseBomber,
  ludoConfig,
  ludoBackHandlerRef,
  onLudoScoreUpdated,
  onCloseLudo,
  baucuaConfig,
  baucuaBackHandlerRef,
  onBaucuaScoreUpdated,
  onCloseBaucua,
  skygardenConfig,
  skygardenBackHandlerRef,
  onSkygardenScoreUpdated,
  onCloseSkygarden,
  boardConfig,
  boardBackHandlerRef,
  onBoardScoreUpdated,
  onCloseBoard,
}: MinigameOverlayHostProps) {
  return (
    <>
      {monopolyConfig && (
        <Suspense fallback={null}>
          <MonopolyGameOverlay
            config={monopolyConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={monopolyBackHandlerRef}
            onScoreUpdated={onMonopolyScoreUpdated}
            onClose={onCloseMonopoly}
          />
        </Suspense>
      )}

      {gunnyConfig && (
        <Suspense fallback={null}>
          <GunnyGameOverlay
            config={gunnyConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={gunnyBackHandlerRef}
            onScoreUpdated={onGunnyScoreUpdated}
            onClose={onCloseGunny}
          />
        </Suspense>
      )}

      {unoConfig && (
        <Suspense fallback={null}>
          <UnoGameOverlay
            config={unoConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={unoBackHandlerRef}
            onScoreUpdated={onUnoScoreUpdated}
            onClose={onCloseUno}
          />
        </Suspense>
      )}

      {kittensConfig && (
        <Suspense fallback={null}>
          <KittensGameOverlay
            config={kittensConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={kittensBackHandlerRef}
            onScoreUpdated={onKittensScoreUpdated}
            onClose={onCloseKittens}
          />
        </Suspense>
      )}

      {bomberConfig && (
        <Suspense fallback={null}>
          <BomberGameOverlay
            config={bomberConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={bomberBackHandlerRef}
            onScoreUpdated={onBomberScoreUpdated}
            onClose={onCloseBomber}
          />
        </Suspense>
      )}

      {ludoConfig && (
        <Suspense fallback={null}>
          <LudoGameOverlay
            config={ludoConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={ludoBackHandlerRef}
            onScoreUpdated={onLudoScoreUpdated}
            onClose={onCloseLudo}
          />
        </Suspense>
      )}

      {baucuaConfig && onCloseBaucua && (
        <Suspense fallback={null}>
          <BauCuaGameOverlay
            config={baucuaConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={baucuaBackHandlerRef}
            onScoreUpdated={onBaucuaScoreUpdated}
            onClose={onCloseBaucua}
          />
        </Suspense>
      )}

      {skygardenConfig && onCloseSkygarden && (
        <Suspense fallback={null}>
          <SkygardenGameOverlay
            config={skygardenConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={skygardenBackHandlerRef}
            onScoreUpdated={onSkygardenScoreUpdated}
            onClose={onCloseSkygarden}
          />
        </Suspense>
      )}

      {boardConfig && onCloseBoard && (
        <Suspense fallback={null}>
          <BoardGameOverlay
            key={`${boardConfig.game}-${boardConfig.roomId ?? 'local'}-${boardConfig.maxPlayers}-${boardConfig.mode}`}
            config={boardConfig}
            containerMode={containerMode}
            safeAreaTop={safeAreaTop}
            safeAreaBottom={safeAreaBottom}
            backHandlerRef={boardBackHandlerRef}
            onScoreUpdated={onBoardScoreUpdated}
            onClose={onCloseBoard}
          />
        </Suspense>
      )}
    </>
  );
}
