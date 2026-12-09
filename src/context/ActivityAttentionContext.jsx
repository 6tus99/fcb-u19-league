import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import supabase from '../lib/supabase';
import { notificationChannel } from '../utils/notificationRouting';
const Context = createContext({ bettingUnread: 0, dashboardUnread: 0, pendingRequests: 0, error: '', refresh: async () => {} });
let sequence = 0;
export function ActivityAttentionProvider({ children }) {
  const { profile } = useAuth();
  const [state, setState] = useState({ bettingUnread: 0, dashboardUnread: 0, pendingRequests: 0, error: '' });
  const reload = useRef(async () => {});
  useEffect(() => {
    if (!profile?.id) return undefined;
    let active = true, running = false, queued = false;
    setState({ bettingUnread: 0, dashboardUnread: 0, pendingRequests: 0, error: '' });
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
          let pendingRequests = 0;
          if (profile.role === 'admin') {
            const { count, error } = await supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
            if (error) throw error;
            pendingRequests = count || 0;
          }
          if (active) setState({ bettingUnread: unread.filter(n => notificationChannel(n) === 'betting').length,
            dashboardUnread: unread.filter(n => notificationChannel(n) === 'dashboard').length, pendingRequests, error: '' });
        } while (active && queued);
      } catch { if (active) setState(prev => ({ ...prev, error: 'Some activity counts could not refresh. Retry before relying on the badge.' })); }
      finally { running = false; }
    };
    reload.current = load; load();
    const channel = supabase.channel(`activity-routing-${profile.id}-${++sequence}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, load);
    if (profile.role === 'admin') channel.on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, load);
    channel.subscribe(status => { if (status === 'SUBSCRIBED') load(); });
    const visible = () => { if (document.visibilityState !== 'hidden') load(); };
    window.addEventListener('focus', visible); document.addEventListener('visibilitychange', visible);
    window.addEventListener('activity-notices-read', load);
    const timer = setInterval(visible, 15000);
    return () => { active = false; reload.current = async () => {}; clearInterval(timer); supabase.removeChannel(channel);
      window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible); window.removeEventListener('activity-notices-read', load); };
  }, [profile?.id, profile?.role]);
  const refresh = useCallback(() => reload.current(), []);
  return <Context.Provider value={{ ...state, refresh }}>{children}</Context.Provider>;
}
export const useActivityAttention = () => useContext(Context);
