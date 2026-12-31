// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewYearCelebrationOverlay } from '../new-year/NewYearCelebrationOverlay';
import { NEW_YEAR_NORMAL_TIMINGS, NEW_YEAR_REDUCED_TIMINGS } from '../new-year/newYearTimeline';
import {
  computeYearTransition,
  getNewYearStorageKey,
  hasSeenNewYearCelebration,
  isNewYearsDay,
  markNewYearCelebrationSeen,
  parsePreviewNewYearParam,
  resetNewYearMemoryCacheForTest,
  resolveNewYearTrigger,
} from '../new-year/newYearCelebration';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mockReducedMotion(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('Annual January 1st New Year Celebration (Pure Logic & Storage)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetNewYearMemoryCacheForTest();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    resetNewYearMemoryCacheForTest();
  });

  it('detects January 1st in client local time and stays silent on Dec 31 / Jan 2 / invalid dates', () => {
    expect(isNewYearsDay(new Date(2027, 0, 1, 0, 0, 0))).toBe(true);
    expect(isNewYearsDay(new Date(2028, 0, 1, 23, 59, 59))).toBe(true);
    expect(isNewYearsDay(new Date(2030, 0, 1, 12, 0, 0))).toBe(true);
    expect(isNewYearsDay(new Date(2026, 11, 31, 23, 59, 59))).toBe(false);
    expect(isNewYearsDay(new Date(2027, 0, 2, 0, 0, 0))).toBe(false);
    expect(isNewYearsDay(new Date(2027, 5, 1, 10, 0, 0))).toBe(false);
    expect(isNewYearsDay(new Date('invalid-date'))).toBe(false);
  });

  it('dynamically computes single-digit and multi-digit year rollovers (2026->2027, 2029->2030, 2099->2100)', () => {
    const t2027 = computeYearTransition(2027);
    expect(t2027.oldYear).toBe(2026);
    expect(t2027.newYear).toBe(2027);
    expect(t2027.digits).toEqual([
      { index: 0, oldDigit: '2', newDigit: '2', changed: false },
      { index: 1, oldDigit: '0', newDigit: '0', changed: false },
      { index: 2, oldDigit: '2', newDigit: '2', changed: false },
      { index: 3, oldDigit: '6', newDigit: '7', changed: true },
    ]);

    const t2030 = computeYearTransition(2030);
    expect(t2030.oldYear).toBe(2029);
    expect(t2030.digits.filter((d) => d.changed).map((d) => d.index)).toEqual([2, 3]);
    expect(t2030.digits[2]).toEqual({ index: 2, oldDigit: '2', newDigit: '3', changed: true });
    expect(t2030.digits[3]).toEqual({ index: 3, oldDigit: '9', newDigit: '0', changed: true });

    const t2100 = computeYearTransition(2100);
    expect(t2100.oldYear).toBe(2099);
    expect(t2100.digits.filter((d) => d.changed).map((d) => d.index)).toEqual([1, 2, 3]);
  });

  it('parses preview query params without touching localStorage', () => {
    const dec31 = new Date(2026, 11, 31, 22, 0, 0);
    const jan1 = new Date(2027, 0, 1, 9, 0, 0);
    expect(parsePreviewNewYearParam('?previewNewYear=1', dec31)).toBe(2027);
    expect(parsePreviewNewYearParam('?previewNewYear=1', jan1)).toBe(2027);
    expect(parsePreviewNewYearParam('?foo=bar&previewNewYear=2030', dec31)).toBe(2030);
    expect(parsePreviewNewYearParam('?previewNewYear=1999', dec31)).toBeNull();
    expect(parsePreviewNewYearParam('?previewNewYear=3000', dec31)).toBeNull();
    expect(parsePreviewNewYearParam('?previewNewYear=abc', dec31)).toBeNull();

    const getSpy = vi.spyOn(Storage.prototype, 'getItem');
    const setSpy = vi.spyOn(Storage.prototype, 'setItem');
    const previewDecision = resolveNewYearTrigger({
      now: dec31,
      search: '?previewNewYear=2027',
    });
    expect(previewDecision).toEqual({ shouldShow: true, newYear: 2027, isPreview: true });
    expect(getSpy).not.toHaveBeenCalled();
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('persists once-per-year seen flags safely and falls back to memory if localStorage throws', () => {
    const key2027 = getNewYearStorageKey(2027);
    expect(key2027).toBe('cnc_new_year_celebration_seen_2027');
    expect(hasSeenNewYearCelebration(2027)).toBe(false);

    markNewYearCelebrationSeen(2027);
    expect(window.localStorage.getItem(key2027)).toBe('1');
    expect(hasSeenNewYearCelebration(2027)).toBe(true);
    expect(hasSeenNewYearCelebration(2028)).toBe(false);

    // Next year Jan 1 triggers cleanly even though 2027 was seen
    expect(resolveNewYearTrigger({ now: new Date(2027, 0, 1, 8, 0, 0), search: '' })).toEqual({
      shouldShow: false,
      newYear: null,
      isPreview: false,
    });
    expect(resolveNewYearTrigger({ now: new Date(2028, 0, 1, 8, 0, 0), search: '' })).toEqual({
      shouldShow: true,
      newYear: 2028,
      isPreview: false,
    });

    // Private-mode storage throw fallback still works in-memory
    resetNewYearMemoryCacheForTest();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(hasSeenNewYearCelebration(2029)).toBe(false);
    expect(() => markNewYearCelebrationSeen(2029)).not.toThrow();
    expect(hasSeenNewYearCelebration(2029)).toBe(true);
  });
});

describe('NewYearCelebrationOverlay DOM Lifecycle, Multi-Digit Rollover, Dismiss & Reduced Motion', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    resetNewYearMemoryCacheForTest();
    mockReducedMotion(false);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
    resetNewYearMemoryCacheForTest();
  });

  const status = () => container.querySelector('[data-testid="new-year-status"]')?.textContent;
  /** Digits as text. The unchanged zero is drawn as the eclipse. */
  const shownDigits = () =>
    Array.from(container.querySelectorAll('.cnc-ny-digit')).map((el) => el.textContent);
  /** The timeline starts after two painted frames. */
  const paintFirstFrames = () =>
    act(() => {
      vi.advanceTimersByTime(40);
    });

  it('stays completely unmounted on Dec 31 and Jan 2', () => {
    act(() => {
      root!.render(
        <NewYearCelebrationOverlay now={new Date(2026, 11, 31, 23, 59, 0)} search="" />,
      );
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).toBeNull();

    act(() => {
      root!.unmount();
    });
    root = createRoot(container);
    act(() => {
      root!.render(<NewYearCelebrationOverlay now={new Date(2027, 0, 2, 0, 1, 0)} search="" />);
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).toBeNull();
  });

  it('runs enter -> sweep -> roll -> celebrate -> exit -> unmount on Jan 1, persists seen flag, and never replays on reload', () => {
    const onComplete = vi.fn();
    const jan1 = new Date(2027, 0, 1, 0, 0, 5);

    act(() => {
      root!.render(
        <NewYearCelebrationOverlay now={jan1} search="" theme="dark" onComplete={onComplete} />,
      );
    });

    const overlay = () =>
      container.querySelector('[data-testid="new-year-celebration-overlay"]') as HTMLElement | null;

    // Stage 1: enter
    expect(overlay()).not.toBeNull();
    expect(overlay()?.getAttribute('data-stage')).toBe('enter');
    expect(overlay()?.getAttribute('data-old-year')).toBe('2026');
    expect(overlay()?.getAttribute('data-new-year')).toBe('2027');
    expect(status()).toBe('Tạm biệt 2026');
    expect(shownDigits()).toEqual(['2', '2', '6']);

    // Marked seen as soon as it is on screen
    paintFirstFrames();
    expect(window.localStorage.getItem('cnc_new_year_celebration_seen_2027')).toBe('1');

    // Stage 2: sweep
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_NORMAL_TIMINGS.sweepAtMs);
    });
    expect(overlay()?.getAttribute('data-stage')).toBe('sweep');

    // Stage 3: roll. The old line and digit are gone before new ones arrive
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_NORMAL_TIMINGS.rollAtMs - NEW_YEAR_NORMAL_TIMINGS.sweepAtMs);
    });
    expect(overlay()?.getAttribute('data-stage')).toBe('roll');
    expect(status()).toBe('');
    expect(shownDigits()).toEqual(['2', '2', '7']);

    // Stage 4: celebrate (Vietnamese copy strictly)
    act(() => {
      vi.advanceTimersByTime(
        NEW_YEAR_NORMAL_TIMINGS.celebrateAtMs - NEW_YEAR_NORMAL_TIMINGS.rollAtMs,
      );
    });
    expect(overlay()?.getAttribute('data-stage')).toBe('celebrate');
    expect(container.querySelector('[data-testid="new-year-greeting"]')?.textContent).toContain(
      'Chúc Mừng Năm Mới 2027',
    );
    expect(status()).toBe('Chào 2027');
    expect(container.querySelector('[data-testid="new-year-greeting"]')?.textContent).toContain(
      'Bùng nổ ván đấu mới cùng Code & Cafe Mini-Games',
    );

    // Stage 5: exit
    act(() => {
      vi.advanceTimersByTime(
        NEW_YEAR_NORMAL_TIMINGS.exitAtMs - NEW_YEAR_NORMAL_TIMINGS.celebrateAtMs,
      );
    });
    expect(overlay()?.getAttribute('data-stage')).toBe('exit');

    // Clean auto-unmount
    act(() => {
      vi.advanceTimersByTime(
        NEW_YEAR_NORMAL_TIMINGS.unmountAtMs - NEW_YEAR_NORMAL_TIMINGS.exitAtMs,
      );
    });
    expect(overlay()).toBeNull();
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Second mount on same Jan 1 does NOT replay
    act(() => {
      root!.unmount();
    });
    root = createRoot(container);
    act(() => {
      root!.render(<NewYearCelebrationOverlay now={jan1} search="" />);
    });
    expect(overlay()).toBeNull();
  });

  it('supports multi-digit 2029 -> 2030 rollover in preview mode without mutating localStorage', () => {
    act(() => {
      root!.render(
        <NewYearCelebrationOverlay
          now={new Date(2026, 6, 15)}
          search="?previewNewYear=2030"
          theme="light"
          containerMode="contained"
        />,
      );
    });

    const ov = container.querySelector('[data-testid="new-year-celebration-overlay"]');
    expect(ov).not.toBeNull();
    expect(ov?.className).toContain('cnc-ny-overlay--light');
    expect(ov?.className).toContain('cnc-ny-overlay--contained');
    expect(ov?.getAttribute('data-preview')).toBe('true');
    expect(container.querySelector('[data-testid="new-year-digit-0"]')?.getAttribute('data-ny-changed')).toBe('false');
    expect(container.querySelector('[data-testid="new-year-digit-1"]')?.getAttribute('data-ny-changed')).toBe('false');
    expect(container.querySelector('[data-testid="new-year-digit-2"]')?.getAttribute('data-ny-changed')).toBe('true');
    expect(container.querySelector('[data-testid="new-year-digit-3"]')?.getAttribute('data-ny-changed')).toBe('true');
    paintFirstFrames();
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_NORMAL_TIMINGS.rollAtMs);
    });
    expect(shownDigits()).toEqual(['2', '3', '0']);
    expect(window.localStorage.getItem('cnc_new_year_celebration_seen_2030')).toBeNull();
  });

  it('dismisses cleanly on Bỏ qua click and Escape key', () => {
    const onComplete = vi.fn();
    act(() => {
      root!.render(
        <NewYearCelebrationOverlay
          now={new Date(2028, 0, 1, 9, 0, 0)}
          search=""
          onComplete={onComplete}
        />,
      );
    });

    const skipBtn = container.querySelector('[data-testid="new-year-skip-button"]') as HTMLButtonElement;
    expect(skipBtn).not.toBeNull();
    expect(skipBtn.textContent?.trim()).toBe('Bỏ qua');

    act(() => {
      skipBtn.click();
    });
    expect(
      container.querySelector('[data-testid="new-year-celebration-overlay"]')?.getAttribute('data-stage'),
    ).toBe('exit');
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_NORMAL_TIMINGS.manualExitMs);
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).toBeNull();
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Escape key dismiss in preview mode
    act(() => {
      root!.unmount();
    });
    root = createRoot(container);
    act(() => {
      root!.render(<NewYearCelebrationOverlay forcePreviewYear={2027} />);
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(
      container.querySelector('[data-testid="new-year-celebration-overlay"]')?.getAttribute('data-stage'),
    ).toBe('exit');
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_NORMAL_TIMINGS.manualExitMs);
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).toBeNull();
  });

  it('respects prefers-reduced-motion with a single calm change and enforces zero forbidden glyphs/hex', () => {
    mockReducedMotion(true);
    const onComplete = vi.fn();

    act(() => {
      root!.render(
        <NewYearCelebrationOverlay
          now={new Date(2027, 0, 1, 7, 30, 0)}
          search=""
          onComplete={onComplete}
        />,
      );
    });

    const ov = container.querySelector('[data-testid="new-year-celebration-overlay"]');
    expect(ov).not.toBeNull();
    expect(ov?.getAttribute('data-reduced-motion')).toBe('true');
    expect(ov?.getAttribute('data-stage')).toBe('enter');
    expect(status()).toBe('Tạm biệt 2026');

    paintFirstFrames();
    act(() => {
      vi.advanceTimersByTime(NEW_YEAR_REDUCED_TIMINGS.celebrateAtMs);
    });
    expect(ov?.getAttribute('data-stage')).toBe('celebrate');
    expect(status()).toBe('Chào 2027');
    expect(shownDigits()).toEqual(['2', '2', '7']);

    act(() => {
      vi.advanceTimersByTime(
        NEW_YEAR_REDUCED_TIMINGS.exitAtMs - NEW_YEAR_REDUCED_TIMINGS.celebrateAtMs,
      );
    });
    expect(
      container.querySelector('[data-testid="new-year-celebration-overlay"]')?.getAttribute('data-stage'),
    ).toBe('exit');

    act(() => {
      vi.advanceTimersByTime(
        NEW_YEAR_REDUCED_TIMINGS.unmountAtMs - NEW_YEAR_REDUCED_TIMINGS.exitAtMs,
      );
    });
    expect(container.querySelector('[data-testid="new-year-celebration-overlay"]')).toBeNull();
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Guardrail check: zero em-dashes, en-dashes, or forbidden amber hex in new-year files
    const newYearDir = path.resolve(__dirname, '../new-year');
    const forbiddenHex = `#f5${'9e0b'}`;
    for (const file of fs.readdirSync(newYearDir)) {
      const content = fs.readFileSync(path.join(newYearDir, file), 'utf8');
      expect(content, `${file} contains em-dash`).not.toContain('\u2014');
      expect(content, `${file} contains en-dash`).not.toContain('\u2013');
      expect(content.toLowerCase(), `${file} contains forbidden amber hex`).not.toContain(forbiddenHex);
    }
  });
});
