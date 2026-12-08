import { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { matchClockState } from '../utils/matchClock';

// Each visible live fixture reads a small server snapshot. Realtime is the fast
// path, polling the fallback. Seconds tick locally from a monotonic server-time
// anchor, so no database writes or per-second requests are needed.
export default function useMatchClock(match, phaseRevision = '') {
  const [sample, setSample] = useState(null);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState(false);
  const id = match?.id, status = match?.status;
  useEffect(() => {
    setSample(null); setError(false);
    if (!id || status !== 'live') return undefined;
    let alive = true, busy = false, queued = false;
    const refresh = async () => {
      if (!alive) return;
      if (busy) { queued = true; return; }
      busy = true;
      const sent = performance.now();
      try {
        const response = await supabase.rpc('get_match_clock', { p_match_id: id });
        if (!alive) return;
        const received = performance.now();
        const data = Array.isArray(response.data) ? response.data[0] : response.data;
        const time = Date.parse(data?.server_now);
        if (response.error || !data || !Number.isFinite(time)) { setError(true); return; }
        setSample({ id, data, at: received, time: time + (received - sent) / 2 });
        setError(false);
      } catch { if (alive) setError(true); }
      finally {
        busy = false;
        if (queued && alive) { queued = false; refresh(); }
      }
    };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const ticker = setInterval(() => setTick(n => n + 1), 1000);
    const poll = setInterval(refresh, 15000);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', visible);
    const channel = supabase.channel(`shared-clock-${id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `id=eq.${id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_events', filter: `match_id=eq.${id}` }, refresh)
      .subscribe(status => {
        if (!alive) return;
        if (status === 'SUBSCRIBED') refresh();
        else if (['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)) setError(true);
      });
    return () => {
      alive = false; clearInterval(ticker); clearInterval(poll);
      window.removeEventListener('online', refresh); window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', visible);
      supabase.removeChannel(channel);
    };
  }, [id, status, phaseRevision]);
  // tick is intentionally a render trigger; performance.now() catches up after
  // background-tab throttling instead of counting delayed interval callbacks.
  void tick;
  if (!id || status !== 'live') return { clock: null, syncing: false, error: false };
  const valid = sample?.id === id;
  const age = valid ? performance.now() - sample.at : Infinity;
  return {
    clock: valid ? matchClockState(sample.data, sample.time + age) : null,
    syncing: !valid && !error,
    error: error || (valid && age > 45000),
  };
}
