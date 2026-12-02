import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';

// Track actual page-level loading independently of authentication.
// No network requests, credentials or persistent state live here.
const LaunchLoadingContext = createContext(null);

export function LaunchLoadingProvider({ children }) {
  const [pending, setPending] = useState(() => new Set());
  const mark = useCallback((token, loading) => {
    setPending((current) => {
      if (current.has(token) === loading) return current;
      const next = new Set(current);
      if (loading) next.add(token);
      else next.delete(token);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ pending: pending.size > 0, mark }), [pending, mark]);
  return <LaunchLoadingContext.Provider value={value}>{children}</LaunchLoadingContext.Provider>;
}

export function useLaunchLoadingState() {
  return useContext(LaunchLoadingContext);
}

export function useLaunchPageLoading(loading) {
  const context = useContext(LaunchLoadingContext);
  const mark = context?.mark;
  const token = useRef(Symbol('page-loading'));
  useLayoutEffect(() => {
    if (!mark) return undefined;
    const id = token.current;
    mark(id, Boolean(loading));
    return () => mark(id, false);
  }, [mark, loading]);
}
