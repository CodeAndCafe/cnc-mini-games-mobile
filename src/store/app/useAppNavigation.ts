import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import type {
  AuthScreenName,
  IUserProfile,
  ReplaceableRoute,
  ScreenRoute,
  SsoSessionEventPayload,
  TabKey,
} from '../../types/models';
import {
  createInitialTabStacks,
  getGlobalEventEmitter,
  isAuthFlowRoute,
  rootRouteForTab,
  routeToTab,
} from './bootHelpers';
import type { BackHandler, RegisteredBackHandler } from './types';

export interface UseAppNavigationParams {
  resolvedInitialRoute: ScreenRoute;
  setSession: (token: string, userId: string, user?: IUserProfile | null) => void;
  refreshProfileInternal: (overrideToken?: string) => Promise<IUserProfile | null>;
}

export function useAppNavigation({
  resolvedInitialRoute,
  setSession,
  refreshProfileInternal,
}: UseAppNavigationParams) {
  const [activeTab, setActiveTab] = useState<TabKey>(() => routeToTab(resolvedInitialRoute));
  const [tabStacks, setTabStacks] = useState<Record<TabKey, ScreenRoute[]>>(() =>
    createInitialTabStacks(resolvedInitialRoute),
  );
  const backHandlersRef = useRef<Map<string, RegisteredBackHandler>>(new Map());
  const [backHandlerCount, setBackHandlerCount] = useState<number>(0);

  const activeTabRef = useRef<TabKey>(activeTab);
  activeTabRef.current = activeTab;
  const tabStacksRef = useRef<Record<TabKey, ScreenRoute[]>>(tabStacks);
  tabStacksRef.current = tabStacks;

  const navigateTab = useCallback((tab: TabKey) => {
    const currentTab = activeTabRef.current;

    if (tab === currentTab) {
      setTabStacks((prev) => {
        const nextRoot = rootRouteForTab(tab);
        const existing = prev[tab];
        if (existing.length === 1 && existing[0]?.name === nextRoot.name) {
          return prev;
        }
        return {
          ...prev,
          [tab]: [nextRoot],
        };
      });
      return;
    }

    activeTabRef.current = tab;
    setActiveTab(tab);
  }, []);

  const navigateReplace = useCallback((target: ReplaceableRoute) => {
    const nextRoute: ScreenRoute =
      typeof target === 'string' ? ({ name: target } as ScreenRoute) : target;

    const currentTab = activeTabRef.current;

    if (nextRoute.name === 'profile' && currentTab !== 'account') {
      setTabStacks((prev) => {
        const cur = prev[currentTab];
        let trimIdx = cur.length;
        while (trimIdx > 0 && isAuthFlowRoute(cur[trimIdx - 1]?.name)) {
          trimIdx -= 1;
        }
        const cleanedCurrent =
          trimIdx > 0 ? cur.slice(0, trimIdx) : [rootRouteForTab(currentTab)];
        return {
          ...prev,
          [currentTab]: cleanedCurrent,
          account: [{ name: 'profile' }],
        };
      });
      activeTabRef.current = 'account';
      setActiveTab('account');
      return;
    }

    if (nextRoute.name === 'login' && currentTab !== 'account') {
      setTabStacks((prev) => {
        const cur = prev[currentTab];
        let trimIdx = cur.length;
        while (trimIdx > 0 && isAuthFlowRoute(cur[trimIdx - 1]?.name)) {
          trimIdx -= 1;
        }
        const cleanedCurrent =
          trimIdx > 0 ? cur.slice(0, trimIdx) : [rootRouteForTab(currentTab)];
        return {
          ...prev,
          [currentTab]: cleanedCurrent,
          account: [{ name: 'profile' }, nextRoute],
        };
      });
      activeTabRef.current = 'account';
      setActiveTab('account');
      return;
    }

    setTabStacks((prev) => {
      const stack = prev[currentTab] ?? [rootRouteForTab(currentTab)];
      if (stack.length <= 1) {
        return { ...prev, [currentTab]: [nextRoute] };
      }
      const base = stack.slice(0, -1);
      const newTop = base[base.length - 1];
      if (newTop && newTop.name === nextRoute.name) {
        if (nextRoute.name === 'login' && nextRoute.prefillUsername) {
          return { ...prev, [currentTab]: [...base.slice(0, -1), nextRoute] };
        }
        return { ...prev, [currentTab]: base };
      }
      if (nextRoute.name === 'profile') {
        let trimIdx = base.length;
        while (trimIdx > 0 && isAuthFlowRoute(base[trimIdx - 1]?.name)) {
          trimIdx -= 1;
        }
        return { ...prev, [currentTab]: [...base.slice(0, trimIdx), nextRoute] };
      }
      return { ...prev, [currentTab]: [...base, nextRoute] };
    });
  }, []);

  const navigateAuth = useCallback((screen: AuthScreenName) => {
    const tab = activeTabRef.current;
    setTabStacks((prev) => {
      const stack = prev[tab] ?? [rootRouteForTab(tab)];
      const top = stack[stack.length - 1];
      if (top && top.name === screen) {
        return prev;
      }
      return {
        ...prev,
        [tab]: [...stack, { name: screen }],
      };
    });
  }, []);

  const goBack = useCallback(() => {
    const tab = activeTabRef.current;
    const stack = tabStacksRef.current[tab] ?? [];
    if (stack.length > 1) {
      setTabStacks((prev) => {
        const cur = prev[tab] ?? [];
        if (cur.length <= 1) {
          return prev;
        }
        return {
          ...prev,
          [tab]: cur.slice(0, -1),
        };
      });
      return;
    }

    if (tab !== 'minigame') {
      activeTabRef.current = 'minigame';
      setActiveTab('minigame');
      return;
    }

    setTabStacks((prev) => ({
      ...prev,
      minigame: [{ name: 'minigame' }],
    }));
  }, []);

  const registerBackHandler = useCallback(
    (id: string, priority: number, handler: BackHandler): (() => void) => {
      const entry: RegisteredBackHandler = { id, priority, handler };
      backHandlersRef.current.set(id, entry);
      setBackHandlerCount(backHandlersRef.current.size);

      return () => {
        if (backHandlersRef.current.get(id) === entry) {
          backHandlersRef.current.delete(id);
          setBackHandlerCount(backHandlersRef.current.size);
        }
      };
    },
    [],
  );

  useEffect(() => {
    const emitter = getGlobalEventEmitter();
    if (!emitter || typeof emitter.addListener !== 'function') {
      return;
    }

    const handleAndroidBack = () => {
      const entries = Array.from(backHandlersRef.current.values()).sort(
        (a, b) => b.priority - a.priority,
      );
      for (const entry of entries) {
        try {
          if (entry.handler()) {
            return;
          }
        } catch {
          // Continue to next handler if a back handler throws
        }
      }
      const curTab = activeTabRef.current;
      const curStack = tabStacksRef.current[curTab] ?? [];
      if (curStack.length > 1) {
        goBack();
        return;
      }
      if (curTab !== 'minigame') {
        activeTabRef.current = 'minigame';
        setActiveTab('minigame');
      }
    };

    const handleSsoSession = (...args: unknown[]) => {
      const first = Array.isArray(args[0]) ? args[0][0] : args[0];
      const payload =
        first && typeof first === 'object' ? (first as Partial<SsoSessionEventPayload>) : null;
      const nextToken = typeof payload?.token === 'string' ? payload.token.trim() : '';
      const nextUserId = typeof payload?.userId === 'string' ? payload.userId.trim() : '';
      if (!nextToken) return;
      setSession(nextToken, nextUserId);
      void refreshProfileInternal(nextToken).catch(() => {});
      setTabStacks((prev) => ({
        ...prev,
        account: [{ name: 'profile' }],
      }));
      activeTabRef.current = 'account';
      setActiveTab('account');
    };

    emitter.addListener('androidBack', handleAndroidBack);
    emitter.addListener('ssoSession', handleSsoSession);
    return () => {
      try {
        emitter.removeListener?.('androidBack', handleAndroidBack);
        emitter.removeListener?.('ssoSession', handleSsoSession);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [goBack, refreshProfileInternal, setSession]);

  return {
    activeTab,
    activeTabRef,
    tabStacks,
    setTabStacks,
    backHandlerCount,
    navigateTab,
    navigateReplace,
    navigateAuth,
    goBack,
    registerBackHandler,
  };
}
