import { appStorageGet, appStorageSet } from '../shell/storageAndCache';
import type { ExtendedAndroidBridge } from '../shell/shellTypes';

export const NEW_YEAR_STORAGE_KEY_PREFIX = 'cnc_new_year_celebration_seen_';
export const NEW_YEAR_PREVIEW_QUERY_PARAM = 'previewNewYear';
export const NEW_YEAR_MIN_PREVIEW_YEAR = 2000;
export const NEW_YEAR_MAX_PREVIEW_YEAR = 2999;

export interface YearDigitTransition {
  index: number;
  oldDigit: string;
  newDigit: string;
  changed: boolean;
}

export interface YearTransition {
  oldYear: number;
  newYear: number;
  digits: YearDigitTransition[];
}

export interface NewYearTriggerDecision {
  shouldShow: boolean;
  newYear: number | null;
  isPreview: boolean;
}

export interface ResolveNewYearTriggerOptions {
  now?: Date;
  forcePreviewYear?: number;
  search?: string;
  bridge?: ExtendedAndroidBridge;
}

const memorySeenYears = new Set<number>();

export function isNewYearsDay(date: Date = new Date()): boolean {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return false;
  }
  return date.getMonth() === 0 && date.getDate() === 1;
}

export function isValidCelebrationYear(year: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= NEW_YEAR_MIN_PREVIEW_YEAR &&
    year <= NEW_YEAR_MAX_PREVIEW_YEAR
  );
}

export function computeYearTransition(newYear: number): YearTransition {
  const safeNewYear = Math.trunc(Number.isFinite(newYear) ? newYear : new Date().getFullYear());
  const oldYear = safeNewYear - 1;
  const rawOld = String(oldYear);
  const rawNew = String(safeNewYear);
  const width = Math.max(4, rawOld.length, rawNew.length);
  const oldPadded = rawOld.padStart(width, '0');
  const newPadded = rawNew.padStart(width, '0');

  const digits: YearDigitTransition[] = [];
  for (let i = 0; i < width; i += 1) {
    const oldDigit = oldPadded[i] ?? '0';
    const newDigit = newPadded[i] ?? '0';
    digits.push({
      index: i,
      oldDigit,
      newDigit,
      changed: oldDigit !== newDigit,
    });
  }

  return {
    oldYear,
    newYear: safeNewYear,
    digits,
  };
}

export function buildDigitReelSequence(oldDigit: string, newDigit: string): string[] {
  const start = Number.parseInt(oldDigit, 10);
  const end = Number.parseInt(newDigit, 10);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return [oldDigit, newDigit];
  }
  const steps = ((end - start + 10) % 10) + 10;
  const reel: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    reel.push(String((start + i) % 10));
  }
  return reel;
}

export function getNewYearStorageKey(newYear: number): string {
  return `${NEW_YEAR_STORAGE_KEY_PREFIX}${Math.trunc(newYear)}`;
}

export function hasSeenNewYearCelebration(
  newYear: number,
  bridge?: ExtendedAndroidBridge,
): boolean {
  const yearInt = Math.trunc(newYear);
  if (memorySeenYears.has(yearInt)) {
    return true;
  }
  const key = getNewYearStorageKey(yearInt);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const direct = window.localStorage.getItem(key);
      if (direct === '1' || direct === 'true') {
        memorySeenYears.add(yearInt);
        return true;
      }
    }
  } catch {
    // Fall back to bridge/memory cache when localStorage is blocked.
  }

  try {
    const stored = appStorageGet(bridge, key);
    if (stored.ok && (stored.value === '1' || stored.value === 'true')) {
      memorySeenYears.add(yearInt);
      return true;
    }
  } catch {
    // Ignore bridge storage read failures.
  }

  return false;
}

export function markNewYearCelebrationSeen(
  newYear: number,
  bridge?: ExtendedAndroidBridge,
): void {
  const yearInt = Math.trunc(newYear);
  memorySeenYears.add(yearInt);
  const key = getNewYearStorageKey(yearInt);

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, '1');
    }
  } catch {
    // Ignore WebView/private-mode localStorage write failures.
  }

  if (bridge) {
    try {
      appStorageSet(bridge, key, '1');
    } catch {
      // Ignore native bridge storage write failures.
    }
  }
}

export function parsePreviewNewYearParam(
  search: string | undefined,
  now: Date = new Date(),
): number | null {
  if (!search || !search.includes(NEW_YEAR_PREVIEW_QUERY_PARAM)) {
    return null;
  }
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const raw = params.get(NEW_YEAR_PREVIEW_QUERY_PARAM)?.trim();
    if (!raw) {
      return null;
    }
    if (raw === '1' || raw.toLowerCase() === 'true') {
      const safeNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
      return safeNow.getMonth() === 11 ? safeNow.getFullYear() + 1 : safeNow.getFullYear();
    }
    if (/^\d{4}$/.test(raw)) {
      const parsed = Number.parseInt(raw, 10);
      if (isValidCelebrationYear(parsed)) {
        return parsed;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveNewYearTrigger(
  options: ResolveNewYearTriggerOptions = {},
): NewYearTriggerDecision {
  const now = options.now ?? new Date();

  if (typeof options.forcePreviewYear === 'number' && isValidCelebrationYear(options.forcePreviewYear)) {
    return {
      shouldShow: true,
      newYear: Math.trunc(options.forcePreviewYear),
      isPreview: true,
    };
  }

  const rawSearch =
    options.search !== undefined
      ? options.search
      : typeof window !== 'undefined' && window.location
        ? window.location.search
        : '';
  const previewYear = parsePreviewNewYearParam(rawSearch, now);
  if (previewYear !== null) {
    return {
      shouldShow: true,
      newYear: previewYear,
      isPreview: true,
    };
  }

  if (!isNewYearsDay(now)) {
    return {
      shouldShow: false,
      newYear: null,
      isPreview: false,
    };
  }

  const year = now.getFullYear();
  if (hasSeenNewYearCelebration(year, options.bridge)) {
    return {
      shouldShow: false,
      newYear: null,
      isPreview: false,
    };
  }

  return {
    shouldShow: true,
    newYear: year,
    isPreview: false,
  };
}

export function resetNewYearMemoryCacheForTest(): void {
  memorySeenYears.clear();
}
