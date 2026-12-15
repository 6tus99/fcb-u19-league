import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import GlassCard from './GlassCard';
import { useAuth } from '../context/AuthContext';
import supabase from '../lib/supabase';
import { DUTY_LABELS } from '../utils/officialReports';
import { formatDate } from '../utils/standings';

function ReportReviewCard({ match, reports, names, title, onRefresh }) {
  const [summary, setSummary] = useState(match.commissioner_summary || '');
  const [saved, setSaved] = useState(match.commissioner_summary ?? null);
  const [message, setMessage] = useState(null), [busy, setBusy] = useState(false), [audio, setAudio] = useState({});
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) {setSummary(match.commissioner_summary || '');setSaved(match.commissioner_summary ?? null);}
  }, [match.commissioner_summary, dirty]);
  const play = async report => {
    const { data, error } = await supabase.storage.from('official-reports').createSignedUrl(report.voice_path,3600);
    if (error) setMessage({ severity: 'error', text: error.message });
    else setAudio(a => ({ ...a, [report.id]: data.signedUrl }));
  };
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('save_commissioner_summary',{ p_match_id:match.id,p_summary:summary,p_expected:saved });
    setBusy(false);
    if (error) setMessage({ severity:'error',text:error.message });
    else {setSaved(summary);setDirty(false);setMessage({ severity:'success',text:'Summary saved. Original Officials’ reports are unchanged.' });onRefresh();}
  };
  return <GlassCard attentionKey="reports" title={title}>
    <Typography variant="body2">{formatDate(match.scheduled_at,true)} · {match.venue || 'Venue TBC'} · {match.status}</Typography>
    {message && <Alert severity={message.severity} sx={{ mt:1 }}>{message.text}</Alert>}
    {!reports.length && <Typography sx={{ my:1 }}>No submitted Official reports yet. Drafts remain private.</Typography>}
    {reports.map(r => <Box key={r.id} sx={{ py:2,borderBottom:1,borderColor:'divider' }}>
      <Typography sx={{ fontWeight:700 }}>{names[r.author_id] || 'Official'} — {DUTY_LABELS[r.duty]}</Typography>
      <Typography variant="caption">Submitted {formatDate(r.submitted_at,true)}</Typography>
      {r.body && <Typography sx={{ whiteSpace:'pre-wrap',overflowWrap:'anywhere',mt:1 }}>{r.body}</Typography>}
      {r.voice_path && (audio[r.id] ? <Box component="audio" src={audio[r.id]} controls sx={{ width:'100%',mt:1 }} /> : <Button onClick={() => play(r)}>Listen to voice report</Button>)}
      {r.body && <Button disabled={Boolean(match.report_finalized_at)} onClick={() => {
        setSummary(s => `${s}${s ? '\n\n' : ''}${names[r.author_id] || 'Official'} — ${DUTY_LABELS[r.duty]}:\n${r.body}`.slice(0,20000));setDirty(true);
      }}>Add text to summary draft</Button>}
    </Box>)}
    <TextField label="Commissioner match summary" multiline minRows={4} fullWidth sx={{ mt:2 }} value={summary}
      inputProps={{ maxLength:20000 }} disabled={busy || Boolean(match.report_finalized_at)} onChange={e=>{setSummary(e.target.value);setDirty(true);}} />
    <Typography variant="caption" display="block">Review text and listen to recordings. Nothing is added automatically. Saving publishes this approved summary on the public match page; original voice reports remain private.</Typography>
    <Button variant="contained" sx={{ mt:1 }} disabled={busy || !dirty || Boolean(match.report_finalized_at)} onClick={save}>Save summary</Button>
    {match.report_finalized_at && <Typography variant="caption" display="block">Finalised report: ask an admin to reopen before changing the summary.</Typography>}
  </GlassCard>;
}
export default function OfficialReportReview() {
  const { profile } = useAuth();
  const [matches,setMatches] = useState([]), [reports,setReports] = useState([]), [names,setNames] = useState({}), [teams,setTeams] = useState({});
  const [error,setError] = useState(''), [loaded,setLoaded] = useState(false);
  const load = useCallback(async () => {
    let query=supabase.from('matches').select('*').order('scheduled_at',{ascending:false});
    if(profile.role!=='admin') query=query.eq('commissioner_id',profile.id);
    const [m,r,t,p] = await Promise.all([query,supabase.from('official_match_reports').select('*').eq('status','submitted').order('submitted_at'),supabase.from('teams').select('id,name'),supabase.from('profiles').select('id,full_name')]);
    setError(m.error?.message || r.error?.message || t.error?.message || p.error?.message || '');
    setMatches(m.data||[]);setReports(r.data||[]);setTeams(Object.fromEntries((t.data||[]).map(x=>[x.id,x.name])));setNames(Object.fromEntries((p.data||[]).map(x=>[x.id,x.full_name])));setLoaded(true);
  },[profile.id,profile.role]);
  useEffect(()=>{load();},[load]);
  return <Box sx={{ mb:3 }}><Typography variant="h6">Officials’ submitted reports &amp; match summaries</Typography>
    <Button onClick={load}>Refresh submitted reports</Button>
    {error && <Alert severity="error">Official reports setup is unavailable: {error}</Alert>}
    {!loaded && <Typography>Loading reports…</Typography>}
    <Box sx={{ display:'grid',gap:2 }}>
      {matches.map(m=><ReportReviewCard key={m.id} match={m} reports={reports.filter(r=>r.match_id===m.id)} names={names}
        title={`${teams[m.home_team_id]||'TBD'} v ${teams[m.away_team_id]||'TBD'}`} onRefresh={load} />)}
    </Box>
  </Box>;
}
