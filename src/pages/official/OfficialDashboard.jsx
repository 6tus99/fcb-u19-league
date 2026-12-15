import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useBeforeUnload, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import PageHeader from '../../components/PageHeader';
import GlassCard from '../../components/GlassCard';
import OfficialVoiceRecorder, { VOICE_LIMIT } from '../../components/OfficialVoiceRecorder';
import { useAuth } from '../../context/AuthContext';
import supabase from '../../lib/supabase';
import { formatDate } from '../../utils/standings';
import { officialDuty, DUTY_LABELS } from '../../utils/officialReports';

function ReportEditor({ match, duty, onBack }) {
  const { profile } = useAuth();
  const [report, setReport] = useState(null), [body, setBody] = useState(''), [voicePath, setVoicePath] = useState(null);
  const [blob, setBlob] = useState(null), [preview, setPreview] = useState(''), [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false), [dirty, setDirty] = useState(false), [message, setMessage] = useState(null);
  const pathRef = useRef(null); pathRef.current = voicePath;
  useBeforeUnload(useCallback(e => { if (dirty || recording) { e.preventDefault(); e.returnValue = ''; } }, [dirty, recording]));
  useEffect(() => {
    let alive = true;
    supabase.from('official_match_reports').select('*').eq('match_id',match.id).eq('author_id',profile.id).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) { setMessage({ severity: 'error', text: `Could not load your report. Database setup may be missing: ${error.message}` }); return; }
      setReport(data); setBody(data?.body || ''); setVoicePath(data?.voice_path || null); setLoaded(true);
    });
    return () => { alive = false; };
  }, [match.id, profile.id]);
  useEffect(() => {
    let url, alive = true; setPreview('');
    if (blob) { url = URL.createObjectURL(blob); setPreview(url); }
    else if (voicePath) supabase.storage.from('official-reports').createSignedUrl(voicePath,3600).then(({ data, error }) => {
      if (!alive) return;
      if (error) setMessage({ severity: 'warning', text: `Cannot play saved audio: ${error.message}` });
      else setPreview(data?.signedUrl || '');
    });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [blob, voicePath]);
  const acceptAudio = file => {
    if (!file || !/^audio\//.test(file.type) || file.size > VOICE_LIMIT) { setMessage({ severity: 'error', text: 'Choose an audio file under 10 MB.' }); return; }
    setBlob(file); setVoicePath(null); pathRef.current=null; setDirty(true);
  };
  const save = async submit => {
    if (recording || busy || !loaded) return;
    if (submit && !window.confirm('Submit this report to the assigned Match Commissioner? Submitted reports cannot be edited.')) return;
    setBusy(true); setMessage(null);
    try {
      let path = pathRef.current;
      if (blob) {
        const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mpeg') ? 'mp3' : blob.type.includes('wav') ? 'wav' : 'webm';
        path = `${profile.id}/${match.id}/${crypto.randomUUID()}.${ext}`;
        const upload = await supabase.storage.from('official-reports').upload(path,blob,{ contentType: blob.type.split(';')[0], upsert: false });
        if (upload.error) throw upload.error;
        // Keep the uploaded reference on a failed save so a retry does not re-upload.
        pathRef.current = path; setVoicePath(path); setBlob(null);
      }
      const { data, error } = await supabase.rpc('save_official_report', { p_match_id: match.id, p_body: body, p_voice_path: path,
        p_submit: submit, p_revision: report?.revision || 0 });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      setReport(row); setDirty(false); setMessage({ severity: 'success', text: submit ? 'Report submitted to the Match Commissioner.' : 'Draft saved. Your text and recording are stored privately.' });
    } catch (error) { setMessage({ severity: 'error', text: error.message || 'Could not save. Your draft remains on this screen.' }); }
    finally { setBusy(false); }
  };
  const submitted = report?.status === 'submitted';
  return <GlassCard title="Your official report">
    <Button disabled={busy || recording} onClick={() => { if (!dirty || window.confirm('Leave without saving these changes?')) onBack(); }}>Back to assignments</Button>
    <Typography sx={{ mb: 1 }}>{DUTY_LABELS[duty]} · {formatDate(match.scheduled_at,true)} · {match.venue || 'Venue TBC'}</Typography>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    {submitted && <Alert severity="success" sx={{ mb: 2 }}>Submitted. The original report is preserved for review.</Alert>}
    <TextField label="Written report (optional if you record audio)" multiline minRows={5} fullWidth value={body}
      disabled={!loaded || busy} InputProps={{ readOnly: submitted }} inputProps={{ maxLength: 10000 }} onChange={e => { setBody(e.target.value); setDirty(true); }} />
    {preview && <Box component="audio" controls src={preview} sx={{ width: '100%', mt: 2 }} />}
    {!submitted && loaded && <Box sx={{ display: 'grid', gap: 1.5, mt: 2 }}>
      <OfficialVoiceRecorder disabled={busy} onRecording={setRecording} onRecorded={acceptAudio} />
      <Button component="label" disabled={busy || recording}>Attach audio instead
        <input type="file" accept="audio/*" hidden onChange={e => { const f=e.target.files?.[0];e.target.value='';if(f)acceptAudio(f); }} />
      </Button>
      {(blob || voicePath) && <Button disabled={busy || recording} color="error" onClick={() => { setBlob(null);setVoicePath(null);pathRef.current=null;setDirty(true); }}>Remove recording</Button>}
      <Typography variant="caption">Save before leaving this page. Recordings are uploaded only when you save or submit. You may submit text, audio, or both.</Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button disabled={busy || recording} variant="outlined" onClick={() => save(false)}>Save draft</Button>
        <Button disabled={busy || recording || (!body.trim() && !blob && !voicePath)} variant="contained" onClick={() => save(true)}>Submit to Commissioner</Button>
      </Box>
    </Box>}
  </GlassCard>;
}
export default function OfficialDashboard() {
  const { profile } = useAuth();
  const location = useLocation();
  const [matches, setMatches] = useState([]), [teams, setTeams] = useState([]), [official, setOfficial] = useState(null);
  const [selected, setSelected] = useState(null), [error, setError] = useState(''), [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    setError('');
    const link = await supabase.from('officials').select('*').eq('user_id',profile.id).maybeSingle();
    if (link.error) { setError(link.error.message); setLoaded(true); return; }
    setOfficial(link.data);
    if (!link.data) { setLoaded(true); return; }
    const [m,t] = await Promise.all([
      supabase.from('matches').select('*').or(`referee_id.eq.${link.data.id},assistant_referee_1_id.eq.${link.data.id},assistant_referee_2_id.eq.${link.data.id}`).order('scheduled_at'),
      supabase.from('teams').select('id,name'),
    ]);
    if (m.error || t.error) setError(m.error?.message || t.error?.message);
    setMatches(m.data || []); setTeams(t.data || []); setLoaded(true);
  }, [profile.id]);
  useEffect(() => { load(); }, [load]);
  const name = id => teams.find(t=>t.id===id)?.name || 'TBD';
  return <Box><PageHeader title="Official" subtitle="Your match assignments and text / voice reports" />
    {error && <Alert severity="error">{error}</Alert>}
    {!loaded ? <Typography>Loading assignments…</Typography> : !official ? <Alert severity="info">Ask the admin to link your Official account in Manage Officials.</Alert> : selected ?
      <ReportEditor key={`${selected.id}-${location.key}`} match={selected} duty={officialDuty(selected,official.id)} onBack={() => {setSelected(null);load();}} /> :
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Button onClick={load}>Refresh assignments</Button>
        {!matches.length && <Alert severity="info">No matches assigned yet.</Alert>}
        {matches.map(m => <GlassCard attentionKey="assignments" key={m.id} title={`${name(m.home_team_id)} v ${name(m.away_team_id)}`}>
          <Chip label={DUTY_LABELS[officialDuty(m,official.id)]} sx={{ mb: 1 }} />
          <Typography>{formatDate(m.scheduled_at,true)} · {m.venue || 'Venue TBC'}</Typography>
          <Typography variant="body2">Status: {m.status}</Typography>
          <Button sx={{ mt: 1 }} variant="outlined" onClick={() => setSelected(m)}>Open report</Button>
        </GlassCard>)}
      </Box>}
  </Box>;
}
