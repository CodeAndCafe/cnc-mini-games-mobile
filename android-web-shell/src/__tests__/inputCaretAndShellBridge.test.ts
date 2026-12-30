import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampGraphemeOffset,
  createInputCaretController,
  deleteGraphemeBeforeSelection,
  scrollInputCaretIntoView,
  syncTextareaAutoGrow,
} from '../input/inputCaretBridge';
import { detectShadowSnowfallSuppressedSurface } from '../shell/hostRuntimeHooks';
import { computeBottomSlotHeightDp } from '../shell/keyboardMetrics';
import {
  appStorageGet,
  appStorageRemove,
  appStorageSet,
  isValidAppStorageKey,
} from '../shell/storageAndCache';

describe('android-web-shell inputCaretBridge, Keystore-only guest token storage, slot math, and surface detection', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('deletes single grapheme clusters cleanly across ZWJ family, skin-tone, flag, VS16, and Vietnamese combining marks', () => {
    const family = '👨‍👩‍👧‍👦';
    expect(deleteGraphemeBeforeSelection(`Hi ${family}`, 3 + family.length)).toEqual({
      nextValue: 'Hi ',
      nextCaret: 3,
      deleted: family,
    });

    const thumbs = '👍🏽';
    expect(deleteGraphemeBeforeSelection(`Ok ${thumbs}!`, 3 + thumbs.length)).toEqual({
      nextValue: 'Ok !',
      nextCaret: 3,
      deleted: thumbs,
    });

    const flag = '🇻🇳';
    expect(deleteGraphemeBeforeSelection(`Go ${flag}`, 3 + flag.length)).toEqual({
      nextValue: 'Go ',
      nextCaret: 3,
      deleted: flag,
    });

    const heart = '❤️';
    expect(deleteGraphemeBeforeSelection(`A${heart}B`, 1 + heart.length)).toEqual({
      nextValue: 'AB',
      nextCaret: 1,
      deleted: heart,
    });

    const decomposed = 'Vi\u0065\u0302\u0323t';
    const res = deleteGraphemeBeforeSelection(decomposed, 5);
    expect(res.nextValue).toBe('Vit');
    expect(res.nextCaret).toBe(2);

    const text = 'A😀B';
    expect(clampGraphemeOffset(text, 2, 'start')).toBe(1);
    expect(clampGraphemeOffset(text, 2, 'end')).toBe(3);
  });

  it('supports multiline textarea forceSync Vietnamese Gboard clear, grapheme deleteBackward, auto-grow, and safe touch focus preservation', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const sr = host.attachShadow({ mode: 'open' });

    const wrap = document.createElement('div');
    wrap.className = 'chat-composer-input-wrap';
    const textareaHost = document.createElement('div');
    textareaHost.id = 'chat-message-input';
    const taShadow = textareaHost.attachShadow({ mode: 'open' });
    const textarea = document.createElement('textarea');
    textarea.id = 'input';
    textarea.value = 'Xin chào 👨‍👩‍👧‍👦';
    taShadow.appendChild(textarea);
    wrap.appendChild(textareaHost);
    sr.appendChild(wrap);

    const tray = document.createElement('div');
    tray.className = 'chat-inline-tray';
    const searchInput = document.createElement('input');
    searchInput.className = 'chat-tray-search-input';
    const backspaceBtn = document.createElement('div');
    backspaceBtn.className = 'chat-inline-tray-backspace-btn';
    tray.appendChild(searchInput);
    tray.appendChild(backspaceBtn);
    sr.appendChild(tray);

    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => 96 });
    Object.defineProperty(textarea, 'clientHeight', { configurable: true, get: () => 48 });

    const controller = createInputCaretController({
      getRoot: () => host.shadowRoot,
      getShadowHost: () => host,
    });
    controller.attach();

    try {
      expect(syncTextareaAutoGrow(textarea, 40, 128)).toBe(96);
      expect(textarea.style.height).toBe('96px');

      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      controller.setCaretMode({
        selector: '#chat-message-input',
        inputMode: 'none',
        keepFocus: true,
      });

      const delRes = controller.deleteBackward({ selector: '#chat-message-input' });
      expect(delRes.ok).toBe(true);
      expect(delRes.value).toBe('Xin chào ');
      expect(textarea.value).toBe('Xin chào ');

      const bsPointer = new window.Event('pointerdown', {
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      backspaceBtn.dispatchEvent(bsPointer);
      expect(bsPointer.defaultPrevented).toBe(true);

      const searchPointer = new window.Event('pointerdown', {
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      searchInput.dispatchEvent(searchPointer);
      expect(searchPointer.defaultPrevented).toBe(false);

      controller.setCaretMode({
        selector: '#chat-message-input',
        inputMode: 'text',
        keepFocus: true,
      });
      textarea.dispatchEvent(new window.Event('compositionstart'));
      textarea.value = 'tiếng việ';
      const clearRes = controller.syncCaret({
        selector: '#chat-message-input',
        value: '',
        selectionStart: 0,
        selectionEnd: 0,
        forceSync: true,
      });
      expect(clearRes.ok).toBe(true);
      expect(textarea.value).toBe('');
      expect(textarea.selectionStart).toBe(0);

      textarea.value = 'line1\nline2\nline3\nline4\nline5';
      scrollInputCaretIntoView(textarea, textarea.value.length);
      expect(textarea.scrollTop).toBe(96);
      scrollInputCaretIntoView(textarea, 0);
      expect(textarea.scrollTop).toBe(0);
    } finally {
      controller.detach();
      host.remove();
    }
  });

  it('persists arcade KV keys through AndroidBridge, blocks auth secrets, and NEVER mirrors cnc_minigame_guest_token to unencrypted localStorage when native Keystore is active', () => {
    const store = new Map<string, string>();
    const mockBridge = {
      getInitialPropsJson: () => '{}',
      getStorage: (k: string) => store.get(k) ?? null,
      setStorage: (k: string, v: string) => {
        store.set(k, v);
      },
      removeStorage: (k: string) => {
        store.delete(k);
      },
      openRauthySso: () => {},
      setCanGoBack: () => {},
      setTheme: () => {},
    };

    expect(isValidAppStorageKey('cnc_minigame_guest_token')).toBe(true);
    expect(isValidAppStorageKey('cnc_minigame_guest_profile')).toBe(true);
    expect(isValidAppStorageKey('token')).toBe(false);
    expect(isValidAppStorageKey('userId')).toBe(false);

    // Non-secret arcade profile mirrors to both bridge and prefixed localStorage
    expect(appStorageSet(mockBridge, 'cnc_minigame_guest_profile', '{"id":"g1"}')).toBe(true);
    expect(store.get('cnc_minigame_guest_profile')).toBe('{"id":"g1"}');
    expect(window.localStorage.getItem('codeandcafe_mobile_cnc_minigame_guest_profile')).toBe(
      '{"id":"g1"}',
    );
    expect(appStorageGet(mockBridge, 'cnc_minigame_guest_profile')).toEqual({
      ok: true,
      value: '{"id":"g1"}',
    });

    // Sensitive guest token MUST stay in native Android Keystore ONLY (never mirrored to localStorage!)
    window.localStorage.setItem('cnc_minigame_guest_token', 'stale-plaintext-leak');
    window.localStorage.setItem('codeandcafe_mobile_cnc_minigame_guest_token', 'stale-prefixed-leak');
    expect(appStorageSet(mockBridge, 'cnc_minigame_guest_token', 'signed-keystore-token-1')).toBe(
      true,
    );
    expect(store.get('cnc_minigame_guest_token')).toBe('signed-keystore-token-1');
    expect(window.localStorage.getItem('cnc_minigame_guest_token')).toBeNull();
    expect(window.localStorage.getItem('codeandcafe_mobile_cnc_minigame_guest_token')).toBeNull();
    expect(appStorageGet(mockBridge, 'cnc_minigame_guest_token')).toEqual({
      ok: true,
      value: 'signed-keystore-token-1',
    });

    // Auth token & userId are never accessible via storage.get
    expect(appStorageGet(mockBridge, 'token')).toEqual({ ok: false, value: null });
    expect(appStorageGet(mockBridge, 'userId')).toEqual({ ok: false, value: null });

    expect(appStorageRemove(mockBridge, 'cnc_minigame_guest_token')).toBe(true);
    expect(appStorageGet(mockBridge, 'cnc_minigame_guest_token')).toEqual({
      ok: true,
      value: null,
    });
  });

  it('maintains 0px double-crush slot math and detects minigame & account surfaces in shadowRoot', () => {
    for (const liveIme of [300, 200, 100, 0]) {
      const slot = computeBottomSlotHeightDp(liveIme, 300, true);
      expect(slot.slotHeightDp).toBe(300);
      expect(liveIme + slot.extraTrayHeightDp).toBe(300);
    }

    const fakeLynxView = document.createElement('div');
    const sr = fakeLynxView.attachShadow({ mode: 'open' });
    const leaderboard = document.createElement('div');
    leaderboard.className = 'arcade-leaderboard-screen';
    sr.appendChild(leaderboard);
    expect(detectShadowSnowfallSuppressedSurface(fakeLynxView as never)).toBe(false);

    const mg = document.createElement('div');
    mg.className = 'minigame-screen';
    sr.appendChild(mg);
    expect(detectShadowSnowfallSuppressedSurface(fakeLynxView as never)).toBe(false);

    const overlay = document.createElement('div');
    overlay.className = 'monopoly-overlay';
    sr.appendChild(overlay);
    expect(detectShadowSnowfallSuppressedSurface(fakeLynxView as never)).toBe(true);
    overlay.remove();
    expect(detectShadowSnowfallSuppressedSurface(fakeLynxView as never)).toBe(false);
  });
});
