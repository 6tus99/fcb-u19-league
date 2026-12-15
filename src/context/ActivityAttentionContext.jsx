import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import supabase from '../lib/supabase';
import { notificationChannel } from '../utils/notificationRouting';
import { dashboardSeenKey, loadDashboardSeen, saveDashboardSeen, unseenDashboardCount, dashboardWorkflowTarget } from '../utils/dashboardGuidance';
const noopVisit = () => () => {};
const initial = { bettingUnread: 0, dashboardUnread: 0, dashboardNewCount: 0, dashboardTargets: [], pendingRequests: 0, error: '' };
const Context = createContext({ ...initial, dashboardOpen: false, beginDashboardVisit: noopVisit, refresh: async () => {} });
let sequence = 0;
export function ActivityAttentionProvider({ children }) {
  const { profile } = useAuth();
  const [state, setState] = useState(initial), [dashboardOpen, setDashboardOpen] = useState(false);
  const reload = useRef(async () => {}), visitCount = useRef(0), acknowledge = useRef(() => {});
  useEffect(() => {
    if (!profile?.id) return undefined;
    let active = true, running = false, queued = false, dashboardRows = [];
    const key = dashboardSeenKey(profile.id, profile.role);
    let seen;
    try { seen = loadDashboardSeen(window.localStorage, key); } catch { seen = new Set(); }
    const persist = () => { try { saveDashboardSeen(window.localStorage, key, seen); } catch { /* Private-browser fallback. */ } };
    const visitIsVisible = () => visitCount.current > 0 && document.visibilityState !== 'hidden';
    const acknowledgeRows = () => {
      if (!active || !visitIsVisible()) return;
      dashboardRows.forEach(n => seen.add(n.id)); persist();
      setState(prev => ({ ...prev, dashboardNewCount: 0 }));
    };
    acknowledge.current = acknowledgeRows;
    setState(initial);
    const load = async () => {
      if (!active) return;
      if (running) { queued = true; return; }
      running = true;
      try {
        do {
          queued = false;
          const unread = [];
          for (let page = 0; ; page++) {
            const { data, error } = await supabase.from('notifications').select('id, title, link, read_at, created_at')
              .eq('user_id', profile.id).is('read_at', null).order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 200, page * 200 + 199);
            if (error) throw error;
            unread.push(...(data || []));
            if ((data || []).length < 200) break;
          }
          if (!active) return;
          dashboardRows = unread.filter(n => notificationChannel(n) === 'dashboard');
          const ids = new Set(dashboardRows.map(n => n.id));
          seen = new Set([...seen].filter(id => ids.has(id)));
          if (visitIsVisible()) for (const n of dashboardRows) seen.add(n.id);
          persist();
          // Workflow attention is separate from the outside red dot. Visiting
          // never writes read_at, resolves requests or hides an actionable card.
          const counts = {
            bettingUnread: unread.filter(n => notificationChannel(n) === 'betting').length,
            dashboardUnread: dashboardRows.length,
            dashboardNewCount: unseenDashboardCount(dashboardRows, seen),
            dashboardTargets: [...new Set(dashboardRows.map(n => dashboardWorkflowTarget(n, profile.role)))], error: '',
          };
          setState(prev => ({ ...prev, ...counts }));
          if (profile.role === 'admin') {
            const { count, error } = await supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
            if (active) setState(prev => ({ ...prev, ...(error ? { error: 'Pending requests could not refresh. Please retry.' } : { pendingRequests: count || 0 }) }));
          }
        } while (active && queued);
      } catch { if (active) setState(prev => ({ ...prev, error: 'Some activity counts could not refresh. Retry before relying on the badge.' })); }
      finally { running = false; }
    };
    reload.current = load; load();
    const channel = supabase.channel(`activity-routing-${profile.id}-${++sequence}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, load);
    if (profile.role === 'admin') channel.on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, load);
    channel.subscribe(status => { if (status === 'SUBSCRIBED') load(); });
    const visible = () => { if (document.visibilityState !== 'hidden') { acknowledgeRows(); load(); } };
    const storageChanged = event => { if (event.key === key) { try { seen = loadDashboardSeen(window.localStorage, key); } catch { /* Keep in-memory state. */ } load(); } };
    window.addEventListener('focus', visible); document.addEventListener('visibilitychange', visible);
    window.addEventListener('activity-notices-read', load); window.addEventListener('storage', storageChanged);
    const timer = setInterval(visible, 15000);
    return () => { active = false; reload.current = async () => {}; acknowledge.current = () => {}; clearInterval(timer); supabase.removeChannel(channel);
      window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible); window.removeEventListener('activity-notices-read', load); window.removeEventListener('storage', storageChanged); };
  }, [profile?.id, profile?.role]);
  const refresh = useCallback(() => reload.current(), []);
  const beginDashboardVisit = useCallback(() => {
    visitCount.current++; setDashboardOpen(true); acknowledge.current(); reload.current();
    return () => { visitCount.current = Math.max(0, visitCount.current - 1); setDashboardOpen(visitCount.current > 0); };
  }, []);
  return <Context.Provider value={{ ...state, dashboardNewCount: dashboardOpen ? 0 : state.dashboardNewCount, dashboardOpen, beginDashboardVisit, refresh }}>{children}</Context.Provider>;
}
export const useActivityAttention = () => useContext(Context);
