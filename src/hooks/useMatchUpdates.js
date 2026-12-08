import { useEffect, useRef, useState } from 'react';
import supabase from '../lib/supabase';

// Subscribe to saved match/event changes, not per-device score calculations.
// Re-read the current database state after reconnect so missed messages are not
// lost. The caller keeps its existing 15-second polling safety net as well.
export default function useMatchUpdates(refresh, matchId = null) {
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; }, [refresh]);
  const [delayed, setDelayed] = useState(() => navigator.onLine === false);
  useEffect(() => {
    let alive = true, pending = false, queued = false, subscribed = false;
    const reload = async () => {
      if (!alive) return;
      if (pending) { queued = true; return; }
      pending = true;
      try {
        const result = await latest.current();
        if (alive && result === false) setDelayed(true);
        else if (alive && subscribed && navigator.onLine !== false) setDelayed(false);
      }
      catch { if (alive) setDelayed(true); }
      finally {
        pending = false;
        if (queued && alive) { queued = false; reload(); }
      }
    };
    const online = () => reload();
    const offline = () => { if (alive) setDelayed(true); };
    const visible = () => { if (document.visibilityState === 'visible') reload(); };
    const settings = table => ({ event: '*', schema: 'public', table, ...(matchId ? { filter: `${table === 'matches' ? 'id' : 'match_id'}=eq.${matchId}` } : {}) });
    const channel = supabase.channel(`match-updates-${matchId || 'all'}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', settings('matches'), reload)
      .on('postgres_changes', settings('match_events'), reload)
      .subscribe(status => {
        if (!alive) return;
        subscribed = status === 'SUBSCRIBED';
        if (subscribed) {
          setDelayed(navigator.onLine === false);
          reload();
        } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) setDelayed(true);
      });
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive = false;
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', visible);
      supabase.removeChannel(channel);
    };
  }, [matchId]);
  return delayed;
}
