import { mergeSquad, playerEventIdentity } from '../../utils/squad';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import PauseRounded from '@mui/icons-material/PauseRounded';
import StopRounded from '@mui/icons-material/StopRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import PageHeader from '../../components/PageHeader';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import StatusChip from '../../components/StatusChip';
import EmptyState from '../../components/EmptyState';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import useMatchUpdates from '../../hooks/useMatchUpdates';
import useMatchClock from '../../hooks/useMatchClock';
import { MatchClockDisplay } from '../../components/SharedMatchClock';
import MatchEventBoard from '../../components/MatchEventBoard';
import { formatDate } from '../../utils/standings';
import supabase from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const EVENT_TYPES = [
  { id: 'goal', label: '⚽ Goal' },
  { id: 'foul', label: '🚩 Foul' },
  { id: 'yellow_card', label: '🟨 Yellow card' },
  { id: 'red_card', label: '🟥 Red card' },
  { id: 'substitution', label: '🔁 Substitution' },
  { id: 'half_time', label: '⏸ End of first half' },
  { id: 'second_half', label: '▶ Second half begins' },
  { id: 'extra_time', label: '➕ Added time' },
  { id: 'note', label: '📝 Note' },
];

const PHASE_BUTTONS = [
  { id: 'half_time', label: 'End of 1st half', color: 'info', Icon: PauseRounded },
  { id: 'second_half', label: '2nd half begins', color: 'success', Icon: PlayArrowRounded },
  { id: 'extra_time', label: 'Added time', color: 'warning', Icon: AddRounded },
];

const EVENT_LABEL = {
  goal: 'Goal',
  foul: 'Foul',
  yellow_card: 'Yellow card',
  red_card: 'Red card',
  substitution: 'Substitution',
};

export default function LiveMatchControl() {
  const { matchId } = useParams();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const [options, setOptions] = useState([]);
  const [teams, setTeams] = useState([]);
  const [match, setMatch] = useState(null);
  const [events, setEvents] = useState([]);
  const [players, setPlayers] = useState([]);
  const [rosterError, setRosterError] = useState('');
  const operation = useRef(false);
  const [minute, setMinute] = useState('0');
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [matchErr, setMatchErr] = useState('');
  const [commissioners, setCommissioners] = useState([]);
  const [editEvent, setEditEvent] = useState(null);
  const [cancelEvent, setCancelEvent] = useState(null);
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reportAction, setReportAction] = useState(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [schemaReady, setSchemaReady] = useState(false);
  const [activeControl,setActiveControl] = useState(null);
  const [controlError,setControlError] = useState('');
  const [claimBusy,setClaimBusy] = useState(false);
  const loadControl = useCallback(async () => {
    if (profile?.role === 'admin') return;
    const {data,error}=await supabase.from('commissioner_controls').select('*').eq('commissioner_id',profile.id).maybeSingle();
    setControlError(error ? 'Match-control database setup is missing or unavailable. Ask the admin to apply the Official reports migration.' : '');
    setActiveControl(data || null);
  },[profile.id,profile.role]);
  useEffect(()=>{loadControl();},[loadControl]);

  const isLive = match?.status === 'live';
  const timing = useMatchClock(match, events.filter(e => ['half_time','second_half'].includes(e.event_type)).map(e => `${e.id}:${e.revision}:${e.cancelled_at}`).join('|'));
  const loadOptions = useCallback(async () => {
    const [m, t, c] = await Promise.all([
      supabase.from('matches').select('*').in('status', ['scheduled', 'live', 'finished']),
      supabase.from('teams').select('*'),
      supabase.from('profiles').select('id, full_name').eq('role', 'commissioner'),
    ]);
    setOptions(m.data || []);
    setTeams(t.data || []);
    setCommissioners(c.data || []);
    setLoaded(true);
  }, []);

  const loadGeneration = useRef(0);
  const loadMatch = useCallback(async (id) => {
    if (!id) return;
    const generation = ++loadGeneration.current;
    setMatchErr('');
    const [m, ev, pl, sq] = await Promise.all([
      supabase.from('matches').select('*').eq('id', id).maybeSingle(),
      supabase.from('match_events').select('*').eq('match_id', id).order('minute', { ascending: true, nullsFirst: false }),
      supabase.from('profiles').select('id, full_name, team_id').eq('role', 'player'),
      supabase.from('squad_players').select('*'),
    ]);
    if (generation !== loadGeneration.current) return;
    if (m.error) {
      setMatch(null);
      setMatchErr(m.error.message);
      return false;
    }
    if (!m.data) {
      setMatch(null);
      setMatchErr('Match not found — it may have been deleted.');
      return;
    }
    if (ev.error) { setMatchErr(ev.error.message); return false; }
    setMatch(m.data);
    setEvents(ev.data || []);
    setSchemaReady(Object.prototype.hasOwnProperty.call(m.data, 'report_finalized_at'));
    if (Object.prototype.hasOwnProperty.call(m.data, 'report_finalized_at')) {
      const h = await supabase.from('match_correction_history').select('*').eq('match_id', id).order('created_at', { ascending: false });
      if (generation !== loadGeneration.current) return;
      setHistory(h.data || []);
    }
    setRosterError(pl.error?.message || sq.error?.message || '');
    if (!pl.error && !sq.error) setPlayers(mergeSquad(pl.data || [], sq.data || []));
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    if (matchId) {
      loadMatch(matchId);
    } else {
      setMatch(null);
    }
  }, [matchId, loadMatch]);

  const refreshCurrent = useCallback(() => {
    const request = matchId ? loadMatch(matchId) : loadOptions();
    return Promise.all([request, loadControl()]).then(results => results[0] !== false);
  }, [matchId, loadMatch, loadOptions, loadControl]);
  useAutoRefresh(refreshCurrent, 15000);

  const updatesDelayed = useMatchUpdates(refreshCurrent, matchId);

  const autoMinute = timing.clock?.autoMinute ?? null;

  // The event minute auto-fills from the running clock — no typing needed.
  useEffect(() => {
    if (autoMinute != null) setMinute(String(autoMinute));
  }, [autoMinute]);

  if (!loaded) return <LoadingSpinner message="Loading live control…" />;

  const teamName = (teamId) => teams.find((t) => t.id === teamId)?.name || 'TBD';
  const commName = (id) => commissioners.find((c) => c.id === id)?.full_name || 'Another commissioner';

  const setMatchStatus = async (status) => {
    if (operation.current) return;
    operation.current=true; setRecording(true);
    try {
      const { data, error } = await supabase.from('matches').update({ status }).eq('id', match.id).select('id').maybeSingle();
      if (error || !data) throw new Error(error?.message || 'This match could not be updated. Your assignment may have changed.');
      setConfirmEnd(false);
      setMessage({ severity:'success',text:status === 'live' ? 'Match is LIVE.' : 'Full time saved. Review the events, then submit and finalise the report.' });
      await Promise.all([loadMatch(match.id),loadControl(),loadOptions()]);
    } catch(error) {setMessage({ severity:'error',text:error.message || 'Could not save the match status. Please retry.' });}
    finally { operation.current=false; setRecording(false); }
  };

  const runEventAction = async (args, success) => {
    if (operation.current) return false;
    if (!schemaReady) {
      setMessage({ severity:'warning',text:'Database setup required: run migration-event-corrections.sql in Supabase first.' });return false;
    }
    operation.current=true;setRecording(true);
    try {
      const { error } = await supabase.rpc(Object.prototype.hasOwnProperty.call(args, 'p_squad_player_id') ? 'save_squad_match_event' : 'save_match_event',{p_match_id:match.id,...args});
      if(error) throw error;
      setMessage({severity:'success',text:success});
      // A committed event must not be offered as a failed save if only the
      // following refresh fails: that could lead to recording it twice.
      try {
        const refreshed = await loadMatch(match.id);
        if (refreshed === false) setMessage({severity:'warning',text:'Event saved. The screen is reconnecting; do not record the same event again.'});
      } catch { setMessage({severity:'warning',text:'Event saved. The screen could not refresh yet; do not record the same event again.'}); }
      return true;
    } catch(error) {setMessage({severity:'error',text:error.message || 'Could not save this event. Please retry.'});return false;}
    finally {operation.current=false;setRecording(false);}
  };

  const recordTeamEvent = async (side, eventType, selected) => {
    const teamId=side === 'home' ? match.home_team_id : match.away_team_id;
    const player=selected.id ? players.find(p=>p.id === selected.id && p.team_id === teamId) : null;
    if(selected.id && !player) {setMessage({severity:'error',text:'This player is no longer in this team. Refresh the roster before saving.'});return false;}
    return runEventAction({p_action:'record',p_event_type:eventType,p_team_id:teamId,...playerEventIdentity(player),p_minute:Number(minute),
      p_description:`${EVENT_LABEL[eventType] || eventType} — ${player?.full_name || selected.full_name}`
    },`${EVENT_LABEL[eventType] || eventType} recorded.`);
  };

  const recordPhase = (eventType) => runEventAction({
    p_action: 'record', p_event_type: eventType, p_minute: Number(minute),
  }, 'Match phase recorded.');

  const changeReport = async () => {
    if (operation.current) return;
    operation.current=true;
    setRecording(true);
    const { error } = await supabase.rpc('manage_match_report', {
      p_match_id: match.id, p_action: reportAction, p_reason: reason || null,
    });
    operation.current=false;
    setRecording(false);
    if (error) return setMessage({ severity: 'error', text: error.message });
    setReportAction(null);
    setMessage({ severity: 'success', text: reportAction === 'finalise' ? 'Report submitted and finalised. Records are now locked.' : 'Report reopened. The assigned commissioner can correct events.' });
    loadMatch(match.id);
  };

  // ---------- picker view ----------
  if (!matchId) {
    // A commissioner only sees the matches they are assigned to officiate;
    // the league admin sees everything (and can always take over control).
    const list = isAdmin ? options : options.filter((m) => m.commissioner_id === profile?.id);
    return (
      <div>
        <PageHeader title="Live Match Control" subtitle="Pick a match to control" />
        {list.length === 0 ? (
          <GlassCard>
            <EmptyState
              message={isAdmin ? 'No scheduled or live matches found.' : "The league admin hasn't assigned you to any matches yet."}
            />
          </GlassCard>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {list
              .sort((a, b) => (a.status === b.status ? new Date(a.scheduled_at) - new Date(b.scheduled_at) : a.status === 'live' ? -1 : 1))
              .map((m) => (
                <Paper
                  key={m.id}
                  sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', border: '1px solid', borderColor: 'cardBorder', borderRadius: 2.5, bgcolor: 'tint' }}
                >
                  <Box sx={{ flex: 1, minWidth: 220 }}>
                    <Typography sx={{ fontWeight: 700 }}>
                      {teamName(m.home_team_id)} vs {teamName(m.away_team_id)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Week {m.week} • {formatDate(m.scheduled_at, true)}
                    </Typography>
                  </Box>
                  <StatusChip status={m.status} />
                  <Box sx={{ textAlign: 'right' }}>
                    {isAdmin && m.commissioner_id && (
                      <Typography variant="caption" color="text.secondary">
                        Officiating: {commName(m.commissioner_id)}
                      </Typography>
                    )}
                    <Button
                      component={RouterLink}
                      to={`/commissioner/match-center/live/${m.id}`}
                      variant={m.status === 'live' ? 'contained' : 'outlined'}
                      color={m.status === 'live' ? 'error' : 'primary'}
                    >
                      {m.status === 'live' ? 'Continue' : 'Open'}
                    </Button>
                  </Box>
                </Paper>
              ))}
          </Box>
        )}
      </div>
    );
  }

  // ---------- control view ----------
  if (matchErr) {
    return (
      <div>
        <PageHeader
          title="Live Match Control"
          action={
            <Button component={RouterLink} to="/commissioner/match-center/live" variant="text" startIcon={<AddRounded style={{ transform: 'rotate(180deg)' }} />}>
              All matches
            </Button>
          }
        />
        <Alert severity="error" sx={{ mb: 2 }}>
          {matchErr}
        </Alert>
      </div>
    );
  }

  // The match data may still be loading — never render the detail card
  // with an empty match (that used to crash the page to a blank screen).
  if (!match) return <LoadingSpinner message="Loading match…" />;

  // Only the assigned commissioner may officiate a match.
  if (!isAdmin && match.commissioner_id !== profile?.id) {
    return (
      <div>
        <PageHeader
          title="Live Match Control"
          action={
            <Button component={RouterLink} to="/commissioner/match-center/live" variant="text" startIcon={<AddRounded style={{ transform: 'rotate(180deg)' }} />}>
              All matches
            </Button>
          }
        />
        <Alert severity="warning" sx={{ mb: 2 }}>
          You are not assigned to officiate this match. {commName(match.commissioner_id)} is the assigned commissioner.
        </Alert>
      </div>
    );
  }

  if (!isAdmin && match.status !== 'finished' && (controlError || activeControl?.match_id !== match.id)) {
    const blocked=Boolean(activeControl && activeControl.match_id!==match.id);
    return <Box><PageHeader title="Live Match Control" subtitle={`${teamName(match.home_team_id)} v ${teamName(match.away_team_id)}`} />
      <Alert severity={controlError?'error':blocked?'warning':'info'} sx={{ mb:2 }}>
        {controlError || (blocked ? 'You already control another match. Finish it or ask an admin to release it. You may still view fixtures and review reports.' : 'Take control to operate this match. This locks control to this match until full time or an admin release—even if you sign out or switch devices.')}
      </Alert>
      {message && <Alert severity={message.severity}>{message.text}</Alert>}
      <Typography>{formatDate(match.scheduled_at,true)} · {match.venue || 'Venue TBC'}</Typography>
      <Button disabled={Boolean(controlError) || blocked || claimBusy} variant="contained" onClick={async()=>{
        setClaimBusy(true);
        const {error}=await supabase.rpc('claim_match_control',{p_match_id:match.id});
        if(error)setMessage({severity:'error',text:error.message});
        await loadControl();setClaimBusy(false);
      }}>Take control of this match</Button>
      {blocked && <Button component={RouterLink} to={`/commissioner/match-center/live/${activeControl.match_id}`}>Return to active match</Button>}
      <Button component={RouterLink} to="/commissioner/match-center/reports">Review reports</Button>
      <Button component={RouterLink} to="/commissioner/match-center/live">All assigned matches</Button>
    </Box>;
  }

  const canCorrect = schemaReady && !match.report_finalized_at && ['live', 'finished'].includes(match.status);
  const home = teams.find((t) => t.id === match.home_team_id);
  const away = teams.find((t) => t.id === match.away_team_id);

  return (
    <div>
      {updatesDelayed && <Alert severity="warning" sx={{ mb:2 }}>Live updates are reconnecting. Changes may be delayed; automatic refresh will catch up when connected.</Alert>}
      <PageHeader
        title="Live Match Control"
        action={
          <Button component={RouterLink} to="/commissioner/match-center/live" variant="text" startIcon={<AddRounded style={{ transform: 'rotate(180deg)' }}/>}>
            All matches
          </Button>
        }
      />

      {message && (
        <Alert severity={message.severity} sx={{ mb: 2 }} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {!schemaReady && <Alert severity="warning" sx={{ mb: 2 }}>Database setup required: run migration-event-corrections.sql to enable safe event recording and corrections.</Alert>}
      {match.status === 'finished' && schemaReady && (
        <Alert severity={match.report_finalized_at ? 'success' : 'info'} sx={{ mb: 2 }}>
          {match.report_finalized_at ? 'Report finalised — match records are locked.' : 'Full time — review and correct events before submitting your report.'}
          <Box sx={{ mt: 1 }}>
            {!match.report_finalized_at && <Button variant="contained" onClick={() => { setReason(''); setReportAction('finalise'); }}>Submit &amp; finalise report</Button>}
            {match.report_finalized_at && isAdmin && <Button onClick={() => { setReason(''); setReportAction('reopen'); }}>Reopen report for corrections</Button>}
          </Box>
        </Alert>
      )}

      <Paper data-live-match-dashboard sx={{ p:{ xs:1.25,sm:2 },borderRadius:3,border:1,borderColor:'cardBorder',bgcolor:'background.paper',mb:3,overflow:'hidden' }}>
        <Box sx={{ display:'flex',justifyContent:'space-between',alignItems:'center',gap:1,pb:1.25,borderBottom:1,borderColor:'cardBorder' }}>
          <Typography sx={{ fontWeight:900,letterSpacing:1,fontSize:{ xs:11,sm:13 } }}>LIVE MATCH DATA</Typography>
          <StatusChip status={match.status}/>
        </Box>
        <Box sx={{ display:'grid',gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)',alignItems:'center',gap:{ xs:.75,sm:2 },py:1.5 }}>
          <Typography sx={{ textAlign:'right',fontWeight:850,fontSize:{ xs:13,sm:19 },lineHeight:1.3,overflowWrap:'anywhere' }}>{home?.name || 'TBD'}</Typography>
          <Box sx={{ textAlign:'center' }}>
            <Typography data-match-score sx={{ fontWeight:900,fontSize:{ xs:32,sm:44 },lineHeight:1.15,color:isLive?'primary.main':'text.primary',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap' }}>{match.home_score} – {match.away_score}</Typography>
            <MatchClockDisplay {...timing} compact/>
          </Box>
          <Typography sx={{ fontWeight:850,fontSize:{ xs:13,sm:19 },lineHeight:1.3,overflowWrap:'anywhere' }}>{away?.name || 'TBD'}</Typography>
        </Box>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ textAlign:'center',mb:1 }}>Week {match.week} · {formatDate(match.scheduled_at,true)} · {match.venue || 'Venue TBC'}</Typography>
        <Box sx={{ display:'flex',justifyContent:'center',gap:1,flexWrap:'wrap' }}>
          {match.status === 'scheduled' && <Button variant="contained" startIcon={<PlayArrowRounded/>} disabled={recording || !schemaReady} onClick={()=>setMatchStatus('live')}>Start match</Button>}
          {isLive && <Button variant="contained" color="error" startIcon={<StopRounded/>} disabled={recording || !schemaReady} onClick={()=>setConfirmEnd(true)}>End match</Button>}
        </Box>
        <MatchEventBoard home={home} away={away} players={players} disabled={recording || !canCorrect}
          onHomeRecord={(type,player)=>recordTeamEvent('home',type,player)} onAwayRecord={(type,player)=>recordTeamEvent('away',type,player)}
          status={match.status} error={message?.severity === 'error' ? message.text : null} rosterError={rosterError}/>
        {(isLive || canCorrect) && !match.report_finalized_at && <>
          <Divider sx={{ my:2 }}/>
          <Box sx={{ display:'flex',alignItems:'center',justifyContent:'space-between',gap:1.5,flexWrap:'wrap' }}>
            <TextField label={isLive ? 'Minute (auto)' : 'Event minute'} type="number" size="small" value={minute}
              onChange={e=>!isLive && setMinute(e.target.value)} inputProps={{ min:0,max:300,readOnly:isLive }} sx={{ width:130 }}/>
            <Box sx={{ display:'flex',gap:1,flexWrap:'wrap',flex:1,justifyContent:{ xs:'flex-start',sm:'flex-end' } }}>
              {isLive && PHASE_BUTTONS.map(b=><Button key={b.id} variant="outlined" color={b.color} disabled={recording || !schemaReady}
                startIcon={<b.Icon fontSize="small"/>} onClick={()=>recordPhase(b.id)} sx={{ fontWeight:750,minHeight:42 }}>{b.label}</Button>)}
            </Box>
          </Box>
        </>}
        <Typography variant="caption" display="block" color="text.secondary" sx={{ mt:1.5,textAlign:'center' }}>
          40 minutes per half · Added time counts automatically · Half-time and full-time remain manual controls.
        </Typography>
      </Paper>

      <Box data-match-timeline>
      <GlassCard title={`Match events (${events.length})`}>
        {events.length === 0 ? (
          <EmptyState message="No events recorded yet." />
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
            {events.map((ev) => (
              <Box key={ev.id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, py: 1, opacity: ev.cancelled_at ? 0.6 : 1, borderBottom: '1px solid', borderColor: 'cardBorder' }}>
                <Typography sx={{ width: 44, fontWeight: 800, color: 'text.secondary' }}>
                  {ev.minute != null ? `${ev.minute}'` : '—'}
                </Typography>
                <Typography>{EVENT_TYPES.find((t) => t.id === ev.event_type)?.label?.slice(0, 2) || '📝'}</Typography>
                {ev.team_id && (
                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: teams.find((t) => t.id === ev.team_id)?.primary_color || 'grey' }} />
                )}
                <Box sx={{ flex: 1, minWidth: 120 }}>
                  <Typography sx={{ textDecoration: ev.cancelled_at ? 'line-through' : 'none' }}>{ev.description || ev.event_type.replace('_', ' ')}</Typography>
                  {ev.cancelled_at && <Typography variant="caption" color="error">Cancelled: {ev.cancellation_reason}</Typography>}
                </Box>
                {canCorrect && !ev.cancelled_at && <Box sx={{ display: 'flex', gap: 0.5 }}>
                  <Button size="small" disabled={recording} onClick={() => { setEditEvent({ ...ev }); setReason(''); }}>Edit</Button>
                  <Button size="small" color="error" disabled={recording} onClick={() => { setCancelEvent(ev); setReason(''); }}>Cancel event</Button>
                </Box>}
              </Box>
            ))}
          </Box>
        )}
      </GlassCard>
      </Box>

      <Dialog open={Boolean(editEvent)} onClose={() => !recording && setEditEvent(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 900 }}>Edit event</DialogTitle>
        <DialogContent>
          {editEvent && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Minute"
                type="number"
                value={editEvent.minute ?? ''}
                onChange={(e) => setEditEvent({ ...editEvent, minute: e.target.value === '' ? null : Number(e.target.value) })}
                inputProps={{ min: 0, max: 300 }}
              />
              <TextField
                label="Type"
                select
                value={editEvent.event_type}
                onChange={(e) => setEditEvent({ ...editEvent, event_type: e.target.value })}
              >
                {EVENT_TYPES.map((t) => (
                  <MenuItem key={t.id} value={t.id}>
                    {t.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Team"
                select
                value={editEvent.team_id || ''}
                onChange={(e) => setEditEvent({ ...editEvent, team_id: e.target.value || null, player_id: null, squad_player_id: null, description: '' })}
              >
                <MenuItem value="">No team</MenuItem>
                {teams.filter((t) => [match.home_team_id, match.away_team_id].includes(t.id)).map((t) => (
                  <MenuItem key={t.id} value={t.id}>
                    {t.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField label="Approved squad player" select value={editEvent.squad_player_id || editEvent.player_id || ''}
                onChange={(e) => {
                  const player = players.find((p) => p.id === e.target.value);
                  setEditEvent({ ...editEvent, player_id: player?.squad_player_id ? null : player?.id || null, squad_player_id: player?.squad_player_id || null,
                    description: player ? `${EVENT_LABEL[editEvent.event_type] || editEvent.event_type} — ${player.full_name}` : '' });
                }}>
                <MenuItem value="">No linked player / enter name below</MenuItem>
                {players.filter((p) => p.team_id === editEvent.team_id).map((p) => <MenuItem key={p.id} value={p.id}>{p.full_name}</MenuItem>)}
              </TextField>
              <TextField
                label="Event description / unregistered player"
                value={editEvent.description || ''}
                onChange={(e) => setEditEvent({ ...editEvent, description: e.target.value })}
                helperText="Choose the approved squad player to keep their exact identity and statistics linked."
              />
              <TextField label="Reason for correction" required value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} />
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={recording} onClick={() => setEditEvent(null)}>Back</Button>
          <Button
            variant="contained"
            disabled={recording || reason.trim().length < 3}
            onClick={async () => {
              const ok = await runEventAction({
                p_action: 'edit', p_event_id: editEvent.id, p_revision: editEvent.revision,
                p_event_type: editEvent.event_type, p_team_id: editEvent.team_id,
                p_player_id: editEvent.player_id || null, p_squad_player_id: editEvent.squad_player_id || null, p_minute: editEvent.minute,
                p_description: editEvent.description || null, p_reason: reason.trim(),
              }, 'Event corrected. Score and player statistics updated.');
              if (ok) setEditEvent(null);
            }}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(cancelEvent)} onClose={() => !recording && setCancelEvent(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancel this event?</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>{cancelEvent?.description || cancelEvent?.event_type?.replace('_', ' ')}</Typography>
          <Alert severity="warning" sx={{ mb: 2 }}>Cancelling a goal subtracts it from the score and player tally. The original event stays in the correction history.</Alert>
          <TextField fullWidth required multiline minRows={2} label="Reason for cancellation" value={reason} onChange={(e) => setReason(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button disabled={recording} onClick={() => setCancelEvent(null)}>Keep event</Button>
          <Button color="error" variant="contained" disabled={recording || reason.trim().length < 3} onClick={async () => {
            const ok = await runEventAction({ p_action: 'cancel', p_event_id: cancelEvent.id, p_revision: cancelEvent.revision, p_reason: reason.trim() }, 'Event cancelled. Score and player statistics updated.');
            if (ok) setCancelEvent(null);
          }}>Confirm cancellation</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmEnd} onClose={() => !recording && setConfirmEnd(false)} maxWidth="xs" fullWidth>
        <DialogTitle>End match?</DialogTitle>
        <DialogContent>Save full time at {match.home_score}–{match.away_score}? You can still correct events before finalising the report.</DialogContent>
        <DialogActions><Button disabled={recording} onClick={() => setConfirmEnd(false)}>Keep playing</Button><Button color="error" variant="contained" disabled={recording} onClick={() => setMatchStatus('finished')}>Confirm full time</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(reportAction)} onClose={() => !recording && setReportAction(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{reportAction === 'reopen' ? 'Reopen match report?' : 'Submit & finalise report?'}</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>{reportAction === 'reopen' ? 'The assigned commissioner will be able to correct events again. This action is recorded.' : 'Confirm you have checked the score, players and all events. Further corrections will require an admin to reopen this report.'}</Typography>
          {reportAction === 'reopen' && <TextField fullWidth required label="Reason for reopening" value={reason} onChange={(e) => setReason(e.target.value)} />}
        </DialogContent>
        <DialogActions><Button disabled={recording} onClick={() => setReportAction(null)}>Back</Button><Button variant="contained" disabled={recording || (reportAction === 'reopen' && reason.trim().length < 3)} onClick={changeReport}>Confirm</Button></DialogActions>
      </Dialog>

      {schemaReady && <Box sx={{ mt: 2 }}>
        <Button onClick={() => setHistoryOpen(!historyOpen)}>{historyOpen ? 'Hide' : 'Show'} correction history ({history.length})</Button>
        {historyOpen && <GlassCard title="Audit trail">
          {history.length === 0 && <Typography>No corrections recorded yet. Older events predate this audit trail.</Typography>}
          {history.map((h) => <Box key={h.id} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography sx={{ fontWeight: 700 }}>{h.action} — {h.actor_name}</Typography>
            <Typography variant="caption">{formatDate(h.created_at, true)}</Typography>
            <Typography variant="body2">{h.reason}</Typography>
            {h.before_data?.event_type && <Typography variant="body2">Before: {h.before_data.minute ?? '—'}′ {h.before_data.event_type} · {h.before_data.description || 'No description'} · {teamName(h.before_data.team_id)}</Typography>}
            {h.after_data?.event_type && <Typography variant="body2">After: {h.after_data.cancelled_at ? 'CANCELLED · ' : ''}{h.after_data.minute ?? '—'}′ {h.after_data.event_type} · {h.after_data.description || 'No description'} · {teamName(h.after_data.team_id)}</Typography>}
          </Box>)}
        </GlassCard>}
      </Box>}

    </div>
  );
}
