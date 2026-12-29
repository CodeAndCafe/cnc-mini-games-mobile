import type { LynxViewElement } from '@lynx-js/web-core/client';
import {
  DEFAULT_CHAT_INPUT_SELECTOR,
  type InputCaretController,
} from '../input/inputCaretBridge';
import { blurFocusedElements } from './keyboardMetrics';
import type { ExtendedAndroidBridge } from './shellTypes';
import { fallbackCopyToClipboard, isSafeHttpsUrl } from './themeSurface';

export function dispatchKeyboardHide(
  bridge: ExtendedAndroidBridge | undefined,
  lynxView: LynxViewElement | null,
  caretController: InputCaretController | null,
  data: Record<string, unknown> | undefined,
) {
  const selector =
    typeof data?.selector === 'string' && data.selector.trim()
      ? data.selector.trim()
      : DEFAULT_CHAT_INPUT_SELECTOR;
  if (data?.keepCaretFocus && caretController) {
    const hideKeepingFocus =
      bridge && typeof bridge.hideKeyboardKeepingFocus === 'function'
        ? () => {
            try {
              bridge.hideKeyboardKeepingFocus?.();
            } catch {
              // Ignore native IME hide errors.
            }
          }
        : bridge && typeof bridge.hideKeyboard === 'function'
          ? () => {
              try {
                bridge.hideKeyboard?.();
              } catch {
                // Ignore native IME hide errors.
              }
            }
          : undefined;
    return caretController.setCaretMode({
      selector,
      inputMode: 'none',
      keepFocus: true,
      dismissSoftKeyboard: true,
      value: typeof data?.value === 'string' ? data.value : undefined,
      selectionStart:
        typeof data?.selectionStart === 'number' ? data.selectionStart : undefined,
      selectionEnd:
        typeof data?.selectionEnd === 'number' ? data.selectionEnd : undefined,
      hideNativeKeyboard: hideKeepingFocus,
    });
  }
  blurFocusedElements(lynxView);
  if (bridge && typeof bridge.hideKeyboard === 'function') {
    try {
      bridge.hideKeyboard();
    } catch {
      // Ignore native IME hide errors.
    }
  }
  return { ok: true };
}

export function dispatchInputSetCaretMode(
  bridge: ExtendedAndroidBridge | undefined,
  caretController: InputCaretController | null,
  data: Record<string, unknown> | undefined,
) {
  const selector =
    typeof data?.selector === 'string' && data.selector.trim()
      ? data.selector.trim()
      : DEFAULT_CHAT_INPUT_SELECTOR;
  const inputMode = data?.inputMode === 'none' ? 'none' : 'text';
  const keepFocus = typeof data?.keepFocus === 'boolean' ? data.keepFocus : true;
  const dismissSoftKeyboardFlag = Boolean(data?.dismissSoftKeyboard);
  const hideNativeIme =
    dismissSoftKeyboardFlag &&
    keepFocus &&
    bridge &&
    typeof bridge.hideKeyboardKeepingFocus === 'function'
      ? () => {
          try {
            bridge.hideKeyboardKeepingFocus?.();
          } catch {
            // Ignore native IME hide errors.
          }
        }
      : dismissSoftKeyboardFlag && bridge && typeof bridge.hideKeyboard === 'function'
        ? () => {
            try {
              bridge.hideKeyboard?.();
            } catch {
              // Ignore native IME hide errors.
            }
          }
        : undefined;
  return (
    caretController?.setCaretMode({
      selector,
      inputMode,
      keepFocus,
      dismissSoftKeyboard: dismissSoftKeyboardFlag,
      reopenKeyboard: Boolean(data?.reopenKeyboard),
      preserveExistingSelection: Boolean(data?.preserveExistingSelection),
      value: typeof data?.value === 'string' ? data.value : undefined,
      selectionStart:
        typeof data?.selectionStart === 'number' ? data.selectionStart : undefined,
      selectionEnd:
        typeof data?.selectionEnd === 'number' ? data.selectionEnd : undefined,
      hideNativeKeyboard: hideNativeIme,
    }) ?? { ok: false }
  );
}

export function dispatchInputSyncCaret(
  caretController: InputCaretController | null,
  data: Record<string, unknown> | undefined,
) {
  const selector =
    typeof data?.selector === 'string' && data.selector.trim()
      ? data.selector.trim()
      : DEFAULT_CHAT_INPUT_SELECTOR;
  return (
    caretController?.syncCaret({
      selector,
      value: typeof data?.value === 'string' ? data.value : undefined,
      selectionStart: typeof data?.selectionStart === 'number' ? data.selectionStart : 0,
      selectionEnd: typeof data?.selectionEnd === 'number' ? data.selectionEnd : undefined,
      inputMode:
        data?.inputMode === 'none' || data?.inputMode === 'text' ? data.inputMode : undefined,
      keepFocus: typeof data?.keepFocus === 'boolean' ? data.keepFocus : true,
      scrollToCaret: typeof data?.scrollToCaret === 'boolean' ? data.scrollToCaret : true,
      force: Boolean(data?.force),
      forceSync: Boolean(data?.forceSync),
      autoGrow: Boolean(data?.autoGrow),
      minHeightPx: typeof data?.minHeightPx === 'number' ? data.minHeightPx : undefined,
      maxHeightPx: typeof data?.maxHeightPx === 'number' ? data.maxHeightPx : undefined,
    }) ?? { ok: false }
  );
}

export function dispatchInputDeleteBackwardGrapheme(
  caretController: InputCaretController | null,
  data: Record<string, unknown> | undefined,
) {
  const selector =
    typeof data?.selector === 'string' && data.selector.trim()
      ? data.selector.trim()
      : DEFAULT_CHAT_INPUT_SELECTOR;
  return (
    caretController?.deleteBackward({
      selector,
      inputMode:
        data?.inputMode === 'none' || data?.inputMode === 'text' ? data.inputMode : undefined,
      keepFocus: typeof data?.keepFocus === 'boolean' ? data.keepFocus : true,
      scrollToCaret: typeof data?.scrollToCaret === 'boolean' ? data.scrollToCaret : true,
    }) ?? { ok: false }
  );
}

export function dispatchShareNative(
  bridge: ExtendedAndroidBridge | undefined,
  data: Record<string, unknown> | undefined,
) {
  const title = typeof data?.title === 'string' ? data.title.trim() : '';
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  const url = typeof data?.url === 'string' ? data.url.trim() : '';
  if (url && !isSafeHttpsUrl(url)) {
    return { shared: false };
  }
  if (!title && !text && !url) {
    return { shared: false };
  }
  if (bridge && typeof bridge.shareText === 'function') {
    return { shared: Boolean(bridge.shareText(title, text, url)) };
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    void navigator.share({ title, text: text || title, url }).catch(() => {});
    return { shared: true };
  }
  const copied = fallbackCopyToClipboard(url || text || title);
  return { shared: copied, copiedFallback: true };
}

export function dispatchClipboardWrite(
  bridge: ExtendedAndroidBridge | undefined,
  data: Record<string, unknown> | undefined,
) {
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text) {
    return { copied: false };
  }
  if (bridge && typeof bridge.copyToClipboard === 'function') {
    return { copied: Boolean(bridge.copyToClipboard(text)) };
  }
  return { copied: fallbackCopyToClipboard(text) };
}
