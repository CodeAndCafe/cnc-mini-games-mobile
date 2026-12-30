import { computeBoardMetrics, LUDO_BOARD_THEMES } from '../ludoBoardLayout';
import { paintCanonicalBoardSurface } from '../ludoRenderer';
import type { LudoGameState } from '../ludoTypes';

export const LUDO_ATLAS_SIZE = 1024;

/** Computes a cheap deterministic signature so the 1024px WebGL2 board texture redraws only on real changes. */
export function computeLudoAtlasSignature(state: LudoGameState, localActorId: string): string {
  const playersSig = state.players
    .map((p) => `${p.seatColor}:${p.displayName}:${p.horsesFinished}`)
    .join(',');
  return `${state.boardTheme}|${state.mode}|${state.currentPlayerIndex}|${state.phase}|${localActorId}|${playersSig}`;
}

/** Paints the canonical Vietnamese CCW Co Ca Ngua board surface into a cached 1024px offscreen canvas. */
export function renderLudoBoardAtlas(
  state: LudoGameState,
  localActorId: string,
  target?: HTMLCanvasElement | null,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = target ?? document.createElement('canvas');
  if (canvas.width !== LUDO_ATLAS_SIZE || canvas.height !== LUDO_ATLAS_SIZE) {
    canvas.width = LUDO_ATLAS_SIZE;
    canvas.height = LUDO_ATLAS_SIZE;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const palette = LUDO_BOARD_THEMES[state.boardTheme] ?? LUDO_BOARD_THEMES.royal_wood;
  const metrics = computeBoardMetrics(LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);
  ctx.clearRect(0, 0, LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);
  paintCanonicalBoardSurface(ctx, state, palette, metrics, 0, localActorId, [], true);
  return canvas;
}

/** Creates a crisp 6-panel (768x128) ivory 3D dice UV texture atlas (red 1 & 6 pips). */
export function createLudoDiceAtlasCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const panel = 128;
  const canvas = document.createElement('canvas');
  canvas.width = panel * 6;
  canvas.height = panel;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pipMap: Record<number, Array<[number, number]>> = {
    1: [[0, 0]],
    2: [[-0.26, -0.26], [0.26, 0.26]],
    3: [[-0.26, -0.26], [0, 0], [0.26, 0.26]],
    4: [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]],
    5: [[-0.26, -0.26], [0.26, -0.26], [0, 0], [-0.26, 0.26], [0.26, 0.26]],
    6: [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0], [0.26, 0], [-0.26, 0.26], [0.26, 0.26]],
  };

  for (let face = 1; face <= 6; face += 1) {
    const x0 = (face - 1) * panel;
    const grad = ctx.createLinearGradient(x0, 0, x0 + panel, panel);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#f5f2e8');
    grad.addColorStop(1, '#e2ddd0');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, panel, panel);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x0 + 3, 3, panel - 6, panel - 6);

    const pipR = face === 1 ? panel * 0.14 : panel * 0.098;
    const color = face === 1 || face === 6 ? '#dc2626' : '#0f172a';
    for (const [px, py] of pipMap[face]) {
      const cx = x0 + panel * (0.5 + px);
      const cy = panel * (0.5 + py);
      ctx.beginPath();
      ctx.arc(cx, cy, pipR, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  return canvas;
}
