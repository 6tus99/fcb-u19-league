import React, { useCallback, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Collapse from '@mui/material/Collapse';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useActivityAttention } from '../context/ActivityAttentionContext';
import { notificationChannel, dashboardNoticeTarget } from '../utils/notificationRouting';
import { formatDate } from '../utils/standings';
import GlassCard from './GlassCard';
import supabase from '../lib/supabase';
let sequence = 0;
export default function ActivityInbox({ channel, roleHome = '/fan' }) {
  const { profile } = useAuth(), navigate = useNavigate();
  const attention = useActivityAttention();
  const [rows, setRows] = useState([]), [pages, setPages] = useState(1), [older, setOlder] = useState(false);
  const [expanded, setExpanded] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const request = useRef({ version: 0 }), reading = useRef(false);
  const load = useCallback(async () => {
    const turn = ++request.current.version;
    try {
      const results = await Promise.all(Array.from({ length: pages }, (_, i) => supabase.from('notifications').select('*')
        .eq('user_id', profile.id).order('created_at', { ascending: false }).order('id', { ascending: false }).range(i * 200, i * 200 + 199)));
      const failed = results.find(r => r.error); if (failed) throw failed.error;
      if (turn !== request.current.version) return;
      setRows(results.flatMap(r => r.data || []).filter(n => notificationChannel(n) === channel));
      setOlder((results[results.length - 1]?.data || []).length === 200); setError('');
    } catch { if (turn === request.current.version) setError('Could not refresh these updates. Please retry.'); }
  }, [profile.id, channel, pages]);
  useEffect(() => {
    const counter = request.current;
    load();
    const ch = supabase.channel(`routed-inbox-${channel}-${profile.id}-${++sequence}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, load).subscribe();
    const timer = setInterval(load, 15000);
    const focus = () => { if (document.visibilityState !== 'hidden') load(); };
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus);
    return () => { counter.version++; clearInterval(timer); supabase.removeChannel(ch); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); };
  }, [profile.id, channel, load]);
  const mark = async notices => {
    if (reading.current) return false;
    const ids = notices.filter(n => !n.read_at).map(n => n.id); if (!ids.length) return true;
    reading.current = true; setBusy(true);
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const { error: failure } = await supabase.from('notifications').update({ read_at: new Date().toISOString() })
          .eq('user_id', profile.id).in('id', ids.slice(i, i + 100)).is('read_at', null);
        if (failure) throw failure;
      }
      window.dispatchEvent(new Event('activity-notices-read')); await load(); return true;
    } catch { setError('Could not mark these updates read. They remain available; please retry.'); return false; }
    finally { reading.current = false; setBusy(false); }
  };
  const unread = channel === 'dashboard' ? attention.dashboardUnread : attention.bettingUnread;
  const pending = channel === 'dashboard' ? attention.pendingRequests : 0;
  return <GlassCard attentionKey={channel === 'dashboard' ? 'workflow' : undefined} sx={{ mb: 3 }}>
    <Box data-activity-inbox={channel}>
      <Typography variant="h6">{channel === 'dashboard' ? 'Dashboard attention' : 'Betting updates'}</Typography>
      {pending > 0 && <Alert severity="warning" sx={{ mt: 1 }} action={<Button onClick={() => navigate('/admin/requests')}>Review requests</Button>}>
        {pending} team request{pending === 1 ? '' : 's'} awaiting your approval. Reading a notification does not resolve a request.
      </Alert>}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{unread} unread {channel === 'dashboard' ? 'dashboard' : 'betting'} update{unread === 1 ? '' : 's'}. {channel === 'dashboard' ? 'Opening your dashboard clears the red dot, not these unread updates. Green-highlighted work cards guide you to what needs attention.' : 'Bet results and betting alerts are kept here, separate from match and community notifications.'}</Typography>
      {(error || attention.error) && <Alert severity="warning" sx={{ mt: 1 }} action={<Button onClick={() => { load(); attention.refresh(); }}>Retry</Button>}>{error || attention.error}</Alert>}
      <Button sx={{ mt: 1 }} onClick={() => setExpanded(v => !v)} aria-expanded={expanded}>{expanded ? 'Hide' : 'Show'} {channel === 'dashboard' ? 'dashboard' : 'betting'} updates</Button>
      <Collapse in={expanded} unmountOnExit>
        {rows.length === 0 && <Typography sx={{ py: 2 }}>No {channel === 'dashboard' ? 'dashboard' : 'betting'} updates in the loaded history.</Typography>}
        {rows.map(n => <Box key={n.id} data-routed-notice={n.id} sx={{ py: 1.25, borderTop: 1, borderColor: 'divider', minWidth: 0 }}>
          <Typography sx={{ fontWeight: n.read_at ? 600 : 800, overflowWrap: 'anywhere' }}>{!n.read_at ? '• ' : ''}{n.title}</Typography>
          {n.body && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{n.body}</Typography>}
          <Typography variant="caption" color="text.secondary">{formatDate(n.created_at, true)}</Typography>
          <Box><Button size="small" disabled={busy} onClick={async () => {
            if (!await mark([n])) return;
            if (channel === 'dashboard') navigate(dashboardNoticeTarget(n, roleHome));
          }}>{channel === 'dashboard' ? 'Open dashboard item' : n.read_at ? 'Read' : 'Mark read'}</Button></Box>
        </Box>)}
        {rows.some(n => !n.read_at) && <Button disabled={busy} onClick={() => mark(rows)}>Mark displayed updates read</Button>}
        {older && <Button disabled={busy} onClick={() => setPages(p => p + 1)}>Load older history</Button>}
      </Collapse>
    </Box>
  </GlassCard>;
}
