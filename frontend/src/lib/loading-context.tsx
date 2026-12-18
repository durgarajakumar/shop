'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { subscribeApiInFlight } from './api';

interface LoadingContextType {
  isNavigating: boolean;
  inFlightCount: number;
  showTopBar: boolean;
  showMainLoader: boolean;
  startNavigation: (targetHref?: string) => void;
}

const LoadingContext = createContext<LoadingContextType>({
  isNavigating: false,
  inFlightCount: 0,
  showTopBar: false,
  showMainLoader: false,
  startNavigation: () => {},
});

export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);
  const [inFlightCount, setInFlightCount] = useState(0);
  const [slowApiVisible, setSlowApiVisible] = useState(false);

  const navFailSafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPathRef = useRef(pathname);

  useEffect(() => {
    return subscribeApiInFlight((count) => {
      setInFlightCount(count);
    });
  }, []);

  const clearTimers = () => {
    if (navFailSafeRef.current) clearTimeout(navFailSafeRef.current);
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
  };

  const startNavigation = useCallback(
    (targetHref?: string) => {
      if (targetHref) {
        const targetPath = targetHref.split('?')[0];
        if (targetPath === pathname && !targetHref.includes('?')) {
          return;
        }
      }
      clearTimers();
      setIsNavigating(true);
      navFailSafeRef.current = setTimeout(() => {
        setIsNavigating(false);
      }, 8000);
    },
    [pathname],
  );

  // Automatically trigger route transition loading when clicking any internal link
  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || !href.startsWith('/')) return;
      startNavigation(href);
    };

    document.addEventListener('click', onDocumentClick, true);
    return () => document.removeEventListener('click', onDocumentClick, true);
  }, [startNavigation]);

  // Clear route transition once pathname updates and pending initial fetches complete
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
    }
    if (!isNavigating) return;

    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    if (inFlightCount === 0) {
      settleTimerRef.current = setTimeout(() => {
        setIsNavigating(false);
      }, 140);
    }
  }, [pathname, inFlightCount, isNavigating]);

  // Show centered loader for slow API operations (> 180ms)
  useEffect(() => {
    if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    if (inFlightCount > 0) {
      slowTimerRef.current = setTimeout(() => {
        setSlowApiVisible(true);
      }, 180);
    } else {
      setSlowApiVisible(false);
    }
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, [inFlightCount]);

  useEffect(() => () => clearTimers(), []);

  const showTopBar = isNavigating || inFlightCount > 0;
  const showMainLoader = isNavigating || slowApiVisible;

  return (
    <LoadingContext.Provider
      value={{ isNavigating, inFlightCount, showTopBar, showMainLoader, startNavigation }}
    >
      {children}
    </LoadingContext.Provider>
  );
}

export const useGlobalLoading = () => useContext(LoadingContext);
