import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import Button from '@mui/material/Button';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Alert from '@mui/material/Alert';
import Grid from '@mui/material/Grid';
import GlassCard from '../../components/GlassCard';
import TeamProfileHeader from '../../components/TeamProfileHeader';
import LoadingSpinner from '../../components/LoadingSpinner';
import MatchCard from '../../components/MatchCard';
import EmptyState from '../../components/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { computeStandings } from '../../utils/standings';
import { mergeSquad } from '../../utils/squad';
import { canEditTeamProfile } from '../../utils/teamBranding';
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
  const [loaded, setLoaded] = useState(false), [error, setError] = useState(''), [tab, setTab] = useState(0);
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
  useAutoRefresh(load, 15000);
  if (!loaded) return <LoadingSpinner message="Loading team profile…" />;
  if (!team) return <Box>{error ? <Alert severity="warning" action={<Button onClick={load}>Retry</Button>}>{error}</Alert> : <EmptyState message="Team not found." />}<Button component={RouterLink} to="/teams">All teams</Button></Box>;
  const teamMatches = matches.filter(m => m.home_team_id === id || m.away_team_id === id).sort((a, b) => (a.scheduled_at ? new Date(a.scheduled_at).getTime() : Infinity) - (b.scheduled_at ? new Date(b.scheduled_at).getTime() : Infinity));
  const table = computeStandings(matches, teams), rank = table.findIndex(r => r.team.id === id) + 1, row = table.find(r => r.team.id === id);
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
    <TeamProfileHeader team={team} row={row} rank={rank} actions={canEditTeamProfile(profile, id) ? <Button component={RouterLink} to={profile.role === 'admin' ? `/admin/teams?teamProfile=${id}` : `/manager?teamProfile=${id}`} variant="outlined">Edit team profile</Button> : null}>
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Team profile sections" sx={{ px: { xs: 1, sm: 3 }, borderTop: '1px solid', borderColor: 'divider' }}>
        {['Overview', 'Squad', 'Matches'].map((name, i) => <Tab key={name} id={`team-tab-${i}`} aria-controls={panel} label={name} />)}
      </Tabs>
    </TeamProfileHeader>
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
