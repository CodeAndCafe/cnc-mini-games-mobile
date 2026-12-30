import type {
  BomberCharacterId,
  BomberEnemyKind,
  BomberMapId,
} from './bomberTypes';

export const BOMBER_CHARACTER_SPRITE_FILES: Record<BomberCharacterId, string> = {
  classic: 'char_classic.webp',
  cyber: 'char_cyber.webp',
  ninja: 'char_ninja.webp',
  barista: 'char_barista.webp',
  golden: 'char_golden.webp',
  glitch: 'char_glitch.webp',
};

export const BOMBER_ENEMY_SPRITE_FILES: Record<BomberEnemyKind, string> = {
  slime: 'enemy_slime.webp',
  frost_slime: 'enemy_frost_slime.webp',
  ghost: 'enemy_ghost.webp',
  gremlin: 'enemy_gremlin.webp',
  knight: 'enemy_knight.webp',
  drone: 'enemy_drone.webp',
  hunter: 'enemy_hunter.webp',
  bug_red: 'enemy_bug_red.webp',
  mem_leak: 'enemy_mem_leak.webp',
  boss_golem: 'boss_golem.webp',
  boss_king: 'boss_king.webp',
  boss_friday: 'boss_friday.webp',
};

export const BOMBER_MAP_BACKDROP_FILES: Record<BomberMapId, string> = {
  cafe_plaza: 'bg_cafe_plaza.webp',
  ice_cavern: 'bg_ice_cavern.webp',
  conveyor_factory: 'bg_conveyor_factory.webp',
  portal_lab: 'bg_portal_lab.webp',
  lava_forge: 'bg_lava_forge.webp',
  neon_cyber: 'bg_neon_cyber.webp',
  server_404: 'bg_server_404.webp',
};

export const BOMBER_SPRITE_FILES = [
  'char_classic.webp',
  'char_cyber.webp',
  'char_ninja.webp',
  'char_barista.webp',
  'char_golden.webp',
  'char_glitch.webp',
  'enemy_slime.webp',
  'enemy_frost_slime.webp',
  'enemy_ghost.webp',
  'enemy_gremlin.webp',
  'enemy_knight.webp',
  'enemy_drone.webp',
  'enemy_hunter.webp',
  'enemy_bug_red.webp',
  'enemy_mem_leak.webp',
  'boss_golem.webp',
  'boss_king.webp',
  'boss_friday.webp',
  'bg_cafe_plaza.webp',
  'bg_ice_cavern.webp',
  'bg_conveyor_factory.webp',
  'bg_portal_lab.webp',
  'bg_lava_forge.webp',
  'bg_neon_cyber.webp',
  'bg_server_404.webp',
] as const;

export const BOMBER_ALL_ASSET_FILES = [
  'hero-banner.webp',
  'trophy.webp',
  ...BOMBER_SPRITE_FILES,
] as const;

export function resolveBomberAssetUrl(fileName: string): string {
  const clean = fileName.replace(/^\/+/, '');
  try {
    if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/_mobile')) {
      return `/_mobile/minigames/bomber/${clean}`;
    }
  } catch {
    // Fallback to relative asset path
  }
  return `./minigames/bomber/${clean}`;
}

interface SpriteCacheEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

const spriteCache = new Map<string, SpriteCacheEntry>();

function requestSprite(fileName: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;

  let entry = spriteCache.get(fileName);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { img, loaded: false, failed: false };
    const current = entry;
    img.onload = () => {
      current.loaded = true;
    };
    img.onerror = () => {
      current.failed = true;
    };
    spriteCache.set(fileName, entry);
    img.src = resolveBomberAssetUrl(fileName);
  }

  if (entry.failed) return null;
  if (entry.loaded && entry.img.complete && entry.img.naturalWidth > 0 && entry.img.naturalHeight > 0) {
    return entry.img;
  }
  return null;
}

export function getCharacterSprite(characterId: BomberCharacterId): HTMLImageElement | null {
  const file = BOMBER_CHARACTER_SPRITE_FILES[characterId] ?? BOMBER_CHARACTER_SPRITE_FILES.classic;
  return requestSprite(file);
}

export function getEnemySprite(kind: BomberEnemyKind): HTMLImageElement | null {
  const file = BOMBER_ENEMY_SPRITE_FILES[kind];
  return file ? requestSprite(file) : null;
}

export function getMapBackdropSprite(mapId: BomberMapId): HTMLImageElement | null {
  const file = BOMBER_MAP_BACKDROP_FILES[mapId] ?? BOMBER_MAP_BACKDROP_FILES.cafe_plaza;
  return requestSprite(file);
}

export function preloadBomberSprites(mapId?: BomberMapId): void {
  if (typeof Image === 'undefined') return;
  if (mapId) {
    requestSprite(BOMBER_MAP_BACKDROP_FILES[mapId] ?? BOMBER_MAP_BACKDROP_FILES.cafe_plaza);
  }
  for (const file of Object.values(BOMBER_CHARACTER_SPRITE_FILES)) {
    requestSprite(file);
  }
  for (const file of Object.values(BOMBER_ENEMY_SPRITE_FILES)) {
    requestSprite(file);
  }
}

export function resetBomberSpriteCacheForTest(): void {
  spriteCache.clear();
}
