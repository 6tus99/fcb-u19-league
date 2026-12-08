import React, { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import InputAdornment from '@mui/material/InputAdornment';
import SearchRounded from '@mui/icons-material/SearchRounded';
import SportsSoccerRounded from '@mui/icons-material/SportsSoccerRounded';
import ReportProblemOutlined from '@mui/icons-material/ReportProblemOutlined';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

const ACTIONS = [
  { id: 'goal', label: 'Goal', Icon: SportsSoccerRounded },
  { id: 'foul', label: 'Foul', Icon: ReportProblemOutlined },
  { id: 'yellow_card', label: 'Yellow card', card: '#f6ca48' },
  { id: 'red_card', label: 'Red card', card: '#ef6969' },
  { id: 'substitution', label: 'Substitution', Icon: SwapHorizRounded },
];
function ActionIcon({ action }) {
  return action.Icon ? <action.Icon sx={{ fontSize:22 }} /> : <Box component="span" aria-hidden="true" sx={{ display:'inline-block',width:14,height:20,borderRadius:'2px',bgcolor:action.card,transform:'rotate(-8deg)',flexShrink:0 }} />;
}

function TeamActionPanel({ side, team, players, disabled, onRecord, error, rosterError }) {
  const theme = useTheme();
  const small = useMediaQuery(theme.breakpoints.down('sm'));
  const [action, setAction] = useState(null);
  const [search, setSearch] = useState('');
  const [manual, setManual] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const squad = players.filter(p => team?.id && p.team_id === team.id);
  const filtered = squad.filter(p => p.full_name?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const busy = disabled || saving;
  const close = () => { if (!saving) setAction(null); };
  const pick = async player => {
    if (sending.current || disabled || !action || !player.full_name?.trim()) return;
    sending.current = true; setSaving(true); setFailed(false);
    try {
      const ok = await onRecord(action.id, { id:player.id || null, full_name:player.full_name.trim() });
      if (ok) { setAction(null); setSearch(''); setName(''); setManual(false); }
      else setFailed(true);
    } catch { setFailed(true); }
    finally { sending.current = false; setSaving(false); }
  };
  return <Box data-team-actions={side} sx={{ gridArea:side,minWidth:0,p:{ xs:1,md:1.5 },border:1,borderColor:'cardBorder',borderRadius:2,bgcolor:'tint',alignSelf:'stretch' }}>
    <Typography variant="overline" sx={{ fontSize:10,fontWeight:900,letterSpacing:1.5,color:'text.secondary' }}>{side === 'home' ? 'Home team' : 'Away team'}</Typography>
    <Box sx={{ display:'flex',alignItems:'flex-start',gap:.75,minHeight:48,mb:1 }}>
      <Box sx={{ width:9,height:9,borderRadius:'50%',bgcolor:team?.primary_color || 'primary.main',flexShrink:0,mt:.65 }} />
      <Typography sx={{ fontWeight:900,fontSize:{ xs:13,sm:15 },lineHeight:1.3,overflowWrap:'anywhere' }}>{team?.name || 'Team TBC'}</Typography>
    </Box>
    <Box sx={{ display:'grid',gap:.75 }}>
      {ACTIONS.map(a => <Button key={a.id} aria-label={`${a.label} — ${team?.name || side}`} disabled={disabled || !team}
        variant={action?.id === a.id ? 'contained' : 'outlined'} fullWidth onClick={() => {setAction(a);setSearch('');setName('');setManual(false);setFailed(false);}}
        sx={{ justifyContent:'flex-start',gap:{ xs:.65,sm:1 },minHeight:49,px:{ xs:.8,sm:1.25 },fontWeight:800,fontSize:{ xs:11,sm:12.5 },lineHeight:1.2,textAlign:'left',textTransform:'uppercase',borderColor:'cardBorder',color:action?.id === a.id ? 'primary.contrastText' : 'text.primary',bgcolor:action?.id === a.id ? 'primary.main' : 'background.paper','&:hover':{ bgcolor:'action.hover',borderColor:'primary.main' } }}>
        <ActionIcon action={a}/><span>{a.label}</span>
      </Button>)}
    </Box>
    <Dialog open={Boolean(action)} onClose={close} fullScreen={small} maxWidth="xs" fullWidth aria-labelledby={`player-picker-${side}`}>
      <DialogTitle id={`player-picker-${side}`} sx={{ fontWeight:900,pb:1 }}>{action?.label} — {team?.name}</DialogTitle>
      <DialogContent dividers sx={{ px:{ xs:2,sm:3 } }}>
        <Typography variant="body2" sx={{ mb:2 }}>Tap a player to record this {action?.label.toLowerCase()} for {team?.name}.</Typography>
        {rosterError && <Alert severity="warning" sx={{ mb:1 }}>Player names could not refresh. {rosterError}</Alert>}
        {failed && <Alert severity="error" sx={{ mb:1 }}>{error || 'Not saved. Check your connection and try again. Your selection stays open.'}</Alert>}
        {squad.length > 0 ? <>
          <TextField fullWidth size="small" label="Find player" value={search} disabled={busy} autoFocus={!small} onChange={e=>setSearch(e.target.value)}
            InputProps={{ startAdornment:<InputAdornment position="start"><SearchRounded fontSize="small"/></InputAdornment> }} sx={{ my:1 }}/>
          <Typography variant="caption" color="text.secondary">{filtered.length} of {squad.length} squad players</Typography>
          <Box sx={{ display:'grid',gap:.75,mt:1 }}>
            {filtered.map(p => <Button key={p.id} aria-label={`Record ${action?.label} for ${p.full_name}`} disabled={busy} variant="outlined" onClick={()=>pick(p)}
              sx={{ minHeight:48,justifyContent:'flex-start',textTransform:'none',fontWeight:750,overflowWrap:'anywhere',textAlign:'left',color:'text.primary',borderColor:'cardBorder' }}>{p.full_name}{p.squad_player_id && <Typography component="span" variant="caption" sx={{ ml:'auto',pl:1 }}>{p.profile_id ? 'Linked account' : 'Squad only'}</Typography>}</Button>)}
          </Box>
          {!filtered.length && <Typography sx={{ py:2 }}>No matching player in this team.</Typography>}
        </> : <Alert severity="info" sx={{ mb:1 }}>No approved player names are available for this team. You may record a name manually.</Alert>}
        {squad.length > 0 && <Button disabled={busy} sx={{ mt:2 }} onClick={()=>setManual(!manual)}>{manual ? 'Hide manual entry' : 'Player not listed / enter name'}</Button>}
        {(manual || squad.length === 0) && <Box component="form" onSubmit={e=>{e.preventDefault();pick({id:null,full_name:name});}} sx={{ mt:1 }}>
          <TextField label="Player name" fullWidth value={name} disabled={busy} onChange={e=>setName(e.target.value)} inputProps={{ maxLength:150 }}
            helperText="A manually entered name is saved with this event but is not linked to a registered player's statistics."/>
          <Button type="submit" variant="contained" disabled={busy || !name.trim()} sx={{ mt:1 }}>Record {action?.label}</Button>
        </Box>}
      </DialogContent>
      <DialogActions><Typography variant="caption" sx={{ flex:1,pl:1 }}>{saving ? 'Saving event…' : 'Only this team’s players are shown.'}</Typography><Button disabled={saving} onClick={close}>Close</Button></DialogActions>
    </Dialog>
  </Box>;
}

export default function MatchEventBoard({ home, away, players, disabled, onHomeRecord, onAwayRecord, status, error, rosterError }) {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  return <Box data-match-operations-board sx={{ display:'grid',gridTemplateAreas:{ xs:'"pitch pitch" "home away"',md:'"home pitch away"' },gridTemplateColumns:{ xs:'minmax(0,1fr) minmax(0,1fr)',md:'minmax(155px,190px) minmax(0,1fr) minmax(155px,190px)' },gap:{ xs:1,md:1.5 },mt:2 }}>
    <TeamActionPanel side="home" team={home} players={players} disabled={disabled} onRecord={onHomeRecord} error={error} rosterError={rosterError}/>
    <Box sx={{ gridArea:'pitch',minWidth:0,display:'flex',flexDirection:'column' }}>
      <Box sx={{ display:'flex',justifyContent:'space-between',gap:1,px:.5,mb:.75 }}>
        <Typography variant="overline" sx={{ fontWeight:800,fontSize:10 }}>Match control</Typography>
        <Typography variant="overline" sx={{ fontWeight:800,fontSize:10,color:status === 'live' ? 'primary.main' : 'text.secondary' }}>{status === 'live' ? 'Live' : status === 'finished' ? 'Full time' : 'Ready for kickoff'}</Typography>
      </Box>
      <Box sx={{ position:'relative',flex:1,aspectRatio:'105 / 68',minHeight:{ xs:175,md:300 },overflow:'hidden',borderRadius:2,border:'1px solid',borderColor:dark?'#658c42':'#6b9045',bgcolor:dark?'#345529':'#487338',backgroundImage:dark?'repeating-linear-gradient(90deg,rgba(224,243,196,.035) 0%,rgba(224,243,196,.035) 10%,rgba(0,0,0,.05) 10%,rgba(0,0,0,.05) 20%)':'repeating-linear-gradient(90deg,rgba(227,245,202,.07) 0%,rgba(227,245,202,.07) 10%,rgba(0,0,0,.045) 10%,rgba(0,0,0,.045) 20%)',boxShadow:'inset 0 0 50px rgba(0,0,0,.16)' }}>
        <svg viewBox="0 0 1050 680" role="img" aria-label="Football pitch illustration — event positions are not tracked" style={{position:'absolute',inset:0,width:'100%',height:'100%'}}>
          <g fill="none" stroke={dark?'#d7e7bf':'#eef4d7'} strokeWidth="3" opacity=".85">
            <rect x="36" y="32" width="978" height="616" rx="2"/><path d="M525 32V648"/><circle cx="525" cy="340" r="88"/>
            <path d="M36 158H196V522H36 M1014 158H854V522H1014 M36 255H92V425H36 M1014 255H958V425H1014"/>
            <path d="M196 270Q260 340 196 410 M854 270Q790 340 854 410"/>
            <path d="M36 52Q56 52 56 32 M994 32Q994 52 1014 52 M36 628Q56 628 56 648 M994 648Q994 628 1014 628"/>
            <path d="M36 306H20V374H36 M1014 306H1030V374H1014"/>
          </g>
          <g fill={dark?'#d7e7bf':'#eef4d7'}><circle cx="525" cy="340" r="4"/><circle cx="145" cy="340" r="4"/><circle cx="905" cy="340" r="4"/></g>
        </svg>
      </Box>
      <Typography variant="caption" sx={{ mt:.75,textAlign:'center',color:'text.secondary',fontSize:11 }}>Choose an action beside the pitch, then tap the player’s name.</Typography>
    </Box>
    <TeamActionPanel side="away" team={away} players={players} disabled={disabled} onRecord={onAwayRecord} error={error} rosterError={rosterError}/>
  </Box>;
}
