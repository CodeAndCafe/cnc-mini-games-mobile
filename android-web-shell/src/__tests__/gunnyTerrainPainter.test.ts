// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GunnyTerrain } from '../components/gunny/gunnyTerrain';
import { paintTerrainToOffscreen } from '../components/gunny/gunnyTerrainPainter';
import {
  GUNNY_TERRAIN_THEMES,
  clearTerrainTextureCache,
  getOrBakeTerrainTextures,
} from '../components/gunny/gunnyTerrainTextures';
import { GUNNY_WORLD, type MapId } from '../components/gunny/gunnyTypes';

interface MockCtxRecorder {
  drawImageCalls: number;
  putImageDataCalls: number;
  strokeCalls: number;
  fillCalls: number;
  fillRectCalls: number;
  strokeRectCalls: number;
  arcCalls: number;
  compositeOps: string[];
  ctx: CanvasRenderingContext2D;
}

function createMock2dContext(): MockCtxRecorder {
  const rec: MockCtxRecorder = {
    drawImageCalls: 0,
    putImageDataCalls: 0,
    strokeCalls: 0,
    fillCalls: 0,
    fillRectCalls: 0,
    strokeRectCalls: 0,
    arcCalls: 0,
    compositeOps: [],
    ctx: null as unknown as CanvasRenderingContext2D,
  };
  let comp = 'source-over';
  const fakeGrad = { addColorStop: vi.fn() };
  const ctx = {
    get globalCompositeOperation() {
      return comp;
    },
    set globalCompositeOperation(v: string) {
      comp = v;
      rec.compositeOps.push(v);
    },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    imageSmoothingEnabled: true,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    clearRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(() => {
      rec.arcCalls += 1;
    }),
    fill: vi.fn(() => {
      rec.fillCalls += 1;
    }),
    stroke: vi.fn(() => {
      rec.strokeCalls += 1;
    }),
    fillRect: vi.fn(() => {
      rec.fillRectCalls += 1;
    }),
    strokeRect: vi.fn(() => {
      rec.strokeRectCalls += 1;
    }),
    createLinearGradient: vi.fn(() => fakeGrad),
    createImageData: vi.fn((w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    })),
    putImageData: vi.fn(() => {
      rec.putImageDataCalls += 1;
    }),
    drawImage: vi.fn(() => {
      rec.drawImageCalls += 1;
    }),
  };
  rec.ctx = ctx as unknown as CanvasRenderingContext2D;
  return rec;
}

describe('Gunny AAA hand-painted terrain painter & texture baker', () => {
  const recorders = new Map<HTMLCanvasElement, MockCtxRecorder>();
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    clearTerrainTextureCache();
    recorders.clear();
    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContextMock(
      this: HTMLCanvasElement,
      kind: string,
    ) {
      if (kind !== '2d') return null;
      let rec = recorders.get(this);
      if (!rec) {
        rec = createMock2dContext();
        recorders.set(this, rec);
      }
      return rec.ctx;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = origGetContext;
    clearTerrainTextureCache();
  });

  it('bakes and caches 1600x900 multi-strata soil & fortress granite bedrock textures across all 5 maps with zero legacy amber', () => {
    const legacyAmber = ['#f5', '9e0b'].join('');
    const maps: readonly MapId[] = ['bridge', 'gulu', 'antcave', 'icepeak', 'volcano'];
    for (const mapId of maps) {
      const themeJson = JSON.stringify(GUNNY_TERRAIN_THEMES[mapId]).toLowerCase();
      expect(themeJson).not.toContain(legacyAmber);
      expect(themeJson).not.toContain(['245,', ' 158,', ' 11'].join(''));

      const first = getOrBakeTerrainTextures(mapId);
      expect(first).not.toBeNull();
      expect(first!.soilCanvas.width).toBe(GUNNY_WORLD.WIDTH);
      expect(first!.soilCanvas.height).toBe(GUNNY_WORLD.HEIGHT);
      expect(first!.bedrockCanvas.width).toBe(GUNNY_WORLD.WIDTH);
      expect(first!.bedrockCanvas.height).toBe(GUNNY_WORLD.HEIGHT);

      // Second call returns cached offscreen canvases (zero re-bake!)
      const second = getOrBakeTerrainTextures(mapId);
      expect(second).toBe(first);

      // Verify fortress masonry painted stone blocks & rivets on bedrock canvas
      const bedRec = recorders.get(first!.bedrockCanvas)!;
      expect(bedRec.fillRectCalls).toBeGreaterThan(200);
      expect(bedRec.arcCalls).toBeGreaterThan(40);
    }
  });

  it('renders full 1600x900 terrain with organic top crust, fortress bedrock trim, and scorched crater rims without altering collision physics', () => {
    const maps: readonly MapId[] = ['bridge', 'gulu', 'antcave', 'icepeak', 'volcano'];
    for (const mapId of maps) {
      const base = new GunnyTerrain(mapId);
      const live = new GunnyTerrain(mapId);
      const outCanvas = document.createElement('canvas');

      // Initial intact render
      paintTerrainToOffscreen(outCanvas, live, base);
      expect(outCanvas.width).toBe(GUNNY_WORLD.WIDTH);
      expect(outCanvas.height).toBe(GUNNY_WORLD.HEIGHT);
      const outRec = recorders.get(outCanvas)!;
      expect(outRec.drawImageCalls).toBeGreaterThanOrEqual(2);
      expect(outRec.fillCalls).toBeGreaterThan(0);
      expect(outRec.strokeCalls).toBeGreaterThan(0);
      expect(outRec.strokeRectCalls).toBeGreaterThan(0); // Fortress bedrock trim

      // Carve a crater on the surface & snapshot exact collision bitmask before/after paint
      const dug = live.digCrater(250, 520, 44);
      expect(dug).toBe(true);
      const foreBefore = new Uint8Array(live.fore);
      const bedBefore = new Uint8Array(live.bedrock);

      paintTerrainToOffscreen(outCanvas, live, base);
      // Physics bitmasks MUST remain 100% bit-exact untouched by visual painting!
      expect(live.fore).toEqual(foreBefore);
      expect(live.bedrock).toEqual(bedBefore);
    }
  });
});
