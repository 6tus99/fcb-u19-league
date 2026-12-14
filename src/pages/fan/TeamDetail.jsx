import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import Button from '@mui/material/Button';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Alert from '@mui/material/Alert';
import Grid from '@mui/material/Grid';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import GlassCard from '../../components/GlassCard';
import TeamBadge from '../../components/TeamBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import MatchCard from '../../components/MatchCard';
import EmptyState from '../../components/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { computeStandings } from '../../utils/standings';
import { mergeSquad } from '../../utils/squad';
import { teamImageUrl, canEditTeamProfile } from '../../utils/teamBranding';
import supabase from '../../lib/supabase';
import useAutoRefresh from '../../hooks/useAutoRefresh';
export default function TeamDetail() {
  const { id } = useParams();
  return <ClubProfile key={id} id={id} />;
}
function ClubProfile({ id }) {
  const { profile } = useAuth();
  const [team, setTeam] = useState(null), [teams, setTeams] = useState([]), [matches, setMatches] = useState([]);
  const [squad, setSquad] = useState([]), [managers, setManagers] = useState([]);
  const [loaded, setLoaded] = useState(false), [error, setError] = useState(''), [tab, setTab] = useState(0), [coverFailed, setCoverFailed] = useState(false);
  const request = useRef({ version: 0 });
  const load = useCallback(async () => {
    const turn = ++request.current.version;
    try {
      const results = await Promise.all([
        supabase.from('teams').select('*').eq('id', id).maybeSingle(),
        supabase.from('teams').select('*'), supabase.from('matches').select('*'),
        supabase.from('profiles').select('id, full_name, role, main_position, detailed_position').eq('team_id', id).in('role', ['player', 'manager']),
        supabase.from('squad_players').select('id, full_name, profile_id, team_id, main_position, detailed_position').eq('team_id', id),
      ]);
      const failed = results.find(r => r.error); if (failed) throw failed.error;
      if (turn !== request.current.version) return;
      const [t, all, m, people, names] = results;
      setTeam(t.data); setTeams(all.data || []); setMatches(m.data || []);
      setManagers((people.data || []).filter(p => p.role === 'manager'));
      setSquad(mergeSquad((people.data || []).filter(p => p.role === 'player'), names.data || [])); setError('');
    } catch { if (turn === request.current.version) setError('Could not refresh this team profile. Please retry; previously loaded details are kept.'); }
    finally { if (turn === request.current.version) setLoaded(true); }
  }, [id]);
  useEffect(() => {
    const counter = request.current; load();
    const channel = supabase.channel(`team-profile-${id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams', filter: `id=eq.${id}` }, load).subscribe();
    return () => { counter.version++; supabase.removeChannel(channel); };
  }, [id, load]);
  useEffect(() => { setCoverFailed(false); }, [team?.cover_path]);
  useAutoRefresh(load, 15000);
  if (!loaded) return <LoadingSpinner message="Loading team profile…" />;
  if (!team) return <Box>{error ? <Alert severity="warning" action={<Button onClick={load}>Retry</Button>}>{error}</Alert> : <EmptyState message="Team not found." />}<Button component={RouterLink} to="/teams">All teams</Button></Box>;
  const teamMatches = matches.filter(m => m.home_team_id === id || m.away_team_id === id).sort((a, b) => (a.scheduled_at ? new Date(a.scheduled_at).getTime() : Infinity) - (b.scheduled_at ? new Date(b.scheduled_at).getTime() : Infinity));
  const table = computeStandings(matches, teams), rank = table.findIndex(r => r.team.id === id) + 1, row = table.find(r => r.team.id === id);
  const cover = !coverFailed && teamImageUrl(team.cover_path);
  const panel = `team-profile-panel-${id}`;
  const squadPanel = <GlassCard title={`Squad (${squad.length})`}>
    {squad.length === 0 ? <EmptyState message="No approved players listed yet." /> : <Box sx={{ display: 'grid', gap: 1 }}>{squad.map(p => <Box key={p.id} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider', minWidth: 0 }}>
      <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{p.full_name}</Typography>
      {p.main_position && <Typography variant="caption" color="text.secondary">{p.main_position}{p.detailed_position ? ` · ${p.detailed_position}` : ''}</Typography>}
    </Box>)}</Box>}
  </GlassCard>;
  const fixturesPanel = <GlassCard title="Fixtures & results">{teamMatches.length === 0 ? <EmptyState message="No matches for this team yet." /> : <Box sx={{ display: 'grid', gap: 1.5 }}>{teamMatches.map(m => <MatchCard key={m.id} match={m} teams={teams} />)}</Box>}</GlassCard>;
  return <Box data-team-profile={id}>
    <Link component={RouterLink} to="/teams" variant="body2" sx={{ fontWeight: 700 }}>← All teams</Link>
    {error && <Alert sx={{ mt: 2 }} severity="warning" action={<Button onClick={load}>Retry</Button>}>{error}</Alert>}
    <Paper sx={{ mt: 1.5, mb: 3, overflow: 'hidden', borderRadius: 3, border: '1px solid', borderColor: 'cardBorder', bgcolor: 'background.paper' }}>
      <Box data-team-cover sx={{ position: 'relative', height: { xs: 180, sm: 260, md: 340 }, background: `linear-gradient(130deg, ${team.primary_color || '#17276a'}, #102147 85%)`, overflow: 'hidden' }}>
        {cover ? <Box component="img" src={cover} alt={`${team.name} cover photo`} onError={() => setCoverFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <Box aria-hidden sx={{ position: 'absolute', inset: 0, opacity: .24, backgroundImage: 'repeating-linear-gradient(120deg, transparent 0 52px, rgba(255,255,255,.12) 52px 104px)' }} />}
      </Box>
      <Box sx={{ px: { xs: 2, sm: 3, md: 4 }, pb: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mt: { xs: -6, sm: -8 }, position: 'relative' }}>
          <Box sx={{ borderRadius: '50%', border: '5px solid', borderColor: 'background.paper', bgcolor: 'background.paper' }}><TeamBadge team={team} size={{ xs: 112, sm: 152 }} /></Box>
          {canEditTeamProfile(profile, id) && <Button component={RouterLink} to={profile.role === 'admin' ? `/admin/teams?teamProfile=${id}` : `/manager?teamProfile=${id}`} variant="outlined" sx={{ mb: .5 }}>Edit team profile</Button>}
        </Box>
        <Typography component="h1" sx={{ mt: 1.5, fontSize: { xs: 28, sm: 36, md: 44 }, fontWeight: 900, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{team.name}</Typography>
        <Typography color="text.secondary" sx={{ mt: .5, fontWeight: 700 }}>{team.short_name} · Under-19 football club</Typography>
        {(team.city || team.stadium) && <Typography sx={{ display: 'flex', alignItems: 'center', gap: .5, mt: 1, overflowWrap: 'anywhere' }}><PlaceRounded fontSize="small" />{[team.city, team.stadium].filter(Boolean).join(' · ')}</Typography>}
        {row && <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: .5, mt: 1.5 }}>
          <Typography sx={{ fontWeight: 800 }}>#{rank} in league</Typography><Typography sx={{ fontWeight: 800, color: 'primary.main' }}>{row.Pts} points</Typography><Typography>{row.P} played · {row.W} wins · {row.D} draws · {row.L} losses</Typography>
        </Box>}
      </Box>
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Team profile sections" sx={{ px: { xs: 1, sm: 3 }, borderTop: '1px solid', borderColor: 'divider' }}>
        {['Overview', 'Squad', 'Matches'].map((name, i) => <Tab key={name} id={`team-tab-${i}`} aria-controls={panel} label={name} />)}
      </Tabs>
    </Paper>
    <Box role="tabpanel" id={panel} aria-labelledby={`team-tab-${tab}`}>
      {tab === 0 && <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 4 }}><GlassCard title="About the club" sx={{ mb: 3 }}>
          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{team.profile_bio || 'This club has not added a team bio yet.'}</Typography>
          {managers.length > 0 && <Box sx={{ mt: 2 }}><Typography variant="caption" color="text.secondary">Team manager{managers.length > 1 ? 's' : ''}</Typography>{managers.map(p => <Typography key={p.id} sx={{ fontWeight: 700 }}>{p.full_name}</Typography>)}</Box>}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{squad.length} approved squad player{squad.length === 1 ? '' : 's'}</Typography>
        </GlassCard>{squadPanel}</Grid>
        <Grid size={{ xs: 12, md: 8 }}>{fixturesPanel}</Grid>
      </Grid>}
      {tab === 1 && squadPanel}{tab === 2 && fixturesPanel}
    </Box>
  </Box>;
}
