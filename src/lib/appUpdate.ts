type HostBridge = {
  call?: (name: string, data: Record<string, unknown>, done: (result: unknown) => void) => void;
};

/**
 * Asks the Android host to look for a newer published version. The answer is drawn by the shell
 * (new version card, "already up to date" or an offline message), so nothing is returned here.
 */
export function checkAppUpdate(): void {
  'background only';
  try {
    const modules = (typeof NativeModules !== 'undefined' ? NativeModules : undefined) as
      | { bridge?: HostBridge }
      | undefined;
    modules?.bridge?.call?.('app.checkUpdate', {}, () => {});
  } catch {
    // The web preview has no Android host
  }
}
