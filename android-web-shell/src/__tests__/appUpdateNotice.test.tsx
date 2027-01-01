import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppUpdateOverlay } from '../update/AppUpdateOverlay';
import { APP_UPDATE_STRINGS } from '../update/appUpdateStrings';
import {
  clearAppUpdateNotice,
  formatUpdateSize,
  installAppUpdateBridge,
  parseAppUpdateNotice,
  useAppUpdateNotice,
  type AppUpdateNotice,
} from '../update/appUpdateNotice';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const AVAILABLE = {
  status: 'available',
  manual: false,
  installedVersionName: '1.2.20',
  installedVersionCode: 26,
  versionName: '1.2.21',
  versionCode: 27,
  sizeBytes: 9_961_472,
  changelog: { vi: ['Một', 'Hai', 'Ba'], en: ['One', 'Two', 'Three'], ja: ['一'] },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  clearAppUpdateNotice();
  vi.useRealTimers();
});

describe('new version card', () => {
  it('only accepts complete notices from the host', () => {
    expect(parseAppUpdateNotice('not json')).toBeNull();
    expect(parseAppUpdateNotice({ status: 'available', versionName: '1.2.21' })).toBeNull();
    expect(parseAppUpdateNotice({ status: 'other' })).toBeNull();
    const notice = parseAppUpdateNotice(JSON.stringify({ ...AVAILABLE, changelog: { vi: ['A', 3, ' '] } }));
    expect(notice?.changelog).toEqual({ vi: ['A'], en: [], ja: [] });
    expect(formatUpdateSize(AVAILABLE.sizeBytes, 'vi')).toBe('9,5 MB');
    expect(formatUpdateSize(AVAILABLE.sizeBytes, 'en')).toBe('9.5 MB');
  });

  it('goes from the host event to the card, and starts or postpones the update', () => {
    const onUpdate = vi.fn();
    const onLater = vi.fn();
    const onClose = vi.fn();
    function Host() {
      const notice = useAppUpdateNotice();
      return notice ? (
        <AppUpdateOverlay
          notice={notice}
          locale="vi"
          theme="dark"
          safeAreaBottom={24}
          onUpdate={onUpdate}
          onLater={onLater}
          onClose={onClose}
        />
      ) : null;
    }
    installAppUpdateBridge();
    act(() => root.render(<Host />));
    expect(container.innerHTML).toBe('');

    act(() => window.__cncAppUpdate?.(JSON.stringify(AVAILABLE)));
    expect(container.querySelector('h2')?.textContent).toBe('Đã có phiên bản 1.2.21');
    expect(container.querySelector('.app-update-meta')?.textContent).toBe(
      'Bạn đang dùng 1.2.20 · 9,5 MB',
    );
    expect(container.querySelectorAll('li')).toHaveLength(2);
    act(() => container.querySelector<HTMLButtonElement>('.app-update-more')?.click());
    expect(container.querySelectorAll('li')).toHaveLength(3);

    const [later, update] = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.app-update-actions button'),
    );
    act(() => later.click());
    expect(onLater).toHaveBeenCalledOnce();
    act(() => update.click());
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(container.querySelector('h2')?.textContent).toBe('Đang tải trong trình duyệt');
    // Closing after the download began must not count as putting the version off.
    act(() => later.click());
    expect(onLater).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('answers a manual check with a short message that goes away by itself', () => {
    const onClose = vi.fn();
    const notice = parseAppUpdateNotice({
      status: 'latest',
      manual: true,
      installedVersionName: '1.2.21',
    }) as AppUpdateNotice;
    act(() =>
      root.render(
        <AppUpdateOverlay
          notice={notice}
          locale="en"
          theme="light"
          safeAreaBottom={0}
          onUpdate={() => {}}
          onLater={() => {}}
          onClose={onClose}
        />,
      ),
    );
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'You have the latest version (1.2.21)',
    );
    act(() => vi.advanceTimersByTime(3300));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('has every text in all three languages without long dashes', () => {
    for (const strings of Object.values(APP_UPDATE_STRINGS)) {
      for (const value of Object.values(strings)) {
        const text = typeof value === 'function' ? value('1.0.0') : value;
        expect(text.trim().length).toBeGreaterThan(0);
        expect(text).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });
});
