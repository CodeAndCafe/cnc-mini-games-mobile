import { GUNNY_MAPS, resolveGunnyAssetUrl } from './gunnyCatalog';
import type { GunnyTerrain } from './gunnyTerrain';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function paintTerrainToOffscreen(
  canvas: HTMLCanvasElement,
  terrain: GunnyTerrain,
  baseTerrain: GunnyTerrain,
): void {
  const mapSpec = GUNNY_MAPS[terrain.mapId];
  const w = terrain.gridW;
  const h = terrain.gridH;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const [crR, crG, crB] = hexToRgb(mapSpec.crustHex);
  const [soR, soG, soB] = hexToRgb(mapSpec.soilHex);
  const [dsR, dsG, dsB] = hexToRgb(mapSpec.deepSoilHex);
  const [brR, brG, brB] = hexToRgb(mapSpec.bedrockHex);
  const rowBytes = w >> 3;

  const isBit = (arr: Uint8Array, gx: number, gy: number): boolean => {
    if (gx < 0 || gx >= w || gy < 0 || gy >= h) return false;
    return (arr[gy * rowBytes + (gx >> 3)] & (1 << (7 - (gx & 7)))) !== 0;
  };
  const wasCarved = (gx: number, gy: number): boolean =>
    isBit(baseTerrain.fore, gx, gy) && !isBit(terrain.fore, gx, gy);

  for (let gy = 0; gy < h; gy += 1) {
    const rowOff = gy * w;
    for (let gx = 0; gx < w; gx += 1) {
      const idx = (rowOff + gx) * 4;
      const bed = isBit(terrain.bedrock, gx, gy);
      const fore = isBit(terrain.fore, gx, gy);
      if (!bed && !fore) {
        data[idx + 3] = 0;
        continue;
      }

      const grain = (((gx * 37 + gy * 91) ^ (gx * gy)) & 15) - 7;
      if (bed) {
        const vein = (gx + gy) % 11 === 0 ? 16 : 0;
        data[idx] = Math.max(0, Math.min(255, brR + grain + vein));
        data[idx + 1] = Math.max(0, Math.min(255, brG + grain + vein));
        data[idx + 2] = Math.max(0, Math.min(255, brB + grain + vein));
        data[idx + 3] = 255;
        continue;
      }

      const nearBlastOuter =
        wasCarved(gx, gy - 2) ||
        wasCarved(gx, gy + 2) ||
        wasCarved(gx - 2, gy) ||
        wasCarved(gx + 2, gy) ||
        wasCarved(gx - 2, gy - 2) ||
        wasCarved(gx + 2, gy - 2) ||
        wasCarved(gx - 2, gy + 2) ||
        wasCarved(gx + 2, gy + 2);
      const nearBlastRim =
        nearBlastOuter ||
        wasCarved(gx, gy - 4) ||
        wasCarved(gx, gy + 4) ||
        wasCarved(gx - 4, gy) ||
        wasCarved(gx + 4, gy);

      const baseTopAir =
        !isBit(baseTerrain.fore, gx, gy - 1) && !isBit(baseTerrain.bedrock, gx, gy - 1);
      const nearBaseTop =
        !nearBlastRim &&
        (baseTopAir ||
          !isBit(baseTerrain.fore, gx, gy - 2) ||
          !isBit(baseTerrain.fore, gx, gy - 3) ||
          !isBit(baseTerrain.fore, gx, gy - 5));

      if (nearBaseTop) {
        const shade = baseTopAir ? 18 : 0;
        data[idx] = Math.max(0, Math.min(255, crR + shade + grain));
        data[idx + 1] = Math.max(0, Math.min(255, crG + shade + grain));
        data[idx + 2] = Math.max(0, Math.min(255, crB + shade + grain));
      } else {
        const depthT = Math.min(1, Math.max(0, (gy - 220) / 180));
        const scorch = nearBlastOuter ? -58 : nearBlastRim ? -34 : 0;
        data[idx] = Math.max(
          0,
          Math.min(255, Math.round(soR + (dsR - soR) * depthT) + grain + scorch),
        );
        data[idx + 1] = Math.max(
          0,
          Math.min(255, Math.round(soG + (dsG - soG) * depthT) + grain + scorch),
        );
        data[idx + 2] = Math.max(
          0,
          Math.min(255, Math.round(soB + (dsB - soB) * depthT) + grain + scorch),
        );
      }
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const IMAGE_CACHE = new Map<string, HTMLImageElement | null>();

export function getCachedGunnyImage(fileName: string): HTMLImageElement | null {
  const cached = IMAGE_CACHE.get(fileName);
  if (cached !== undefined) return cached;
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  IMAGE_CACHE.set(fileName, null);
  img.onload = () => {
    IMAGE_CACHE.set(fileName, img);
  };
  img.onerror = () => {
    IMAGE_CACHE.set(fileName, null);
  };
  img.src = resolveGunnyAssetUrl(fileName);
  return null;
}
