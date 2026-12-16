import MatchVenueCard from '../../components/MatchVenueCard';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import Grid from '@mui/material/Grid';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import StatusChip from '../../components/StatusChip';
import SharedMatchClock from '../../components/SharedMatchClock';
import EmptyState from '../../components/EmptyState';
import { formatDate } from '../../utils/standings';
import supabase from '../../lib/supabase';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import useMatchUpdates from '../../hooks/useMatchUpdates';

const EVENT_ICONS = {
  goal: '⚽',
  yellow_card: '🟨',
  red_card: '🟥',
  substitution: '🔁',
  foul: '🚩',
  half_time: '⏸',
  second_half: '▶',
  extra_time: '➕',
  note: '📝',
};

export default function MatchDetail() {
  const { id } = useParams();
  const [match, setMatch] = useState(null);
  const [teams, setTeams] = useState([]);
  const [events, setEvents] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const loadGeneration = useRef(0);
  const loadMatch = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const [{ data, error: matchError }, t, e] = await Promise.all([
      supabase.from('matches').select('*').eq('id', id).maybeSingle(),
      supabase.from('teams').select('*'),
      supabase
        .from('match_events')
        .select('*')
        .eq('match_id', id)
        .order('minute', { ascending: true, nullsFirst: false }),
    ]);
    if (generation !== loadGeneration.current) return;
    if (matchError || t.error || e.error) { setLoaded(true); return false; }
    setMatch(data);
    setTeams(t.data || []);
    setEvents(e.data || []);
    setLoaded(true);
    return true;
  }, [id]);

  useEffect(() => {
    loadMatch();
  }, [loadMatch]);
  useAutoRefresh(loadMatch, 15000);

  const updatesDelayed = useMatchUpdates(loadMatch, id);

  if (!loaded) return <LoadingSpinner message="Loading match…" />;
  if (!match && updatesDelayed) return <Alert severity="warning">Could not refresh this match. Reconnecting automatically…</Alert>;
  if (!match) return <EmptyState message="Match not found." />;

  const home = teams.find((t) => t.id === match.home_team_id);
  const away = teams.find((t) => t.id === match.away_team_id);

  return (
    <Box>
      {updatesDelayed && <Alert severity="warning" sx={{ mb:2 }}>Live updates are reconnecting. Changes may be delayed; automatic refresh will catch up when connected.</Alert>}

      <Link component={RouterLink} to="/matches" variant="body2" sx={{ fontWeight: 600 }}>
        ← All matches
      </Link>

      {match.commissioner_summary && <Paper sx={{ p:2, mt:2, border:1, borderColor:'cardBorder' }}>
        <Typography variant="h6">Match summary</Typography>
        <Typography sx={{ whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{match.commissioner_summary}</Typography>
      </Paper>}
      <Paper
        sx={{
          mt: 1.5,
          p: { xs: 3, md: 4 },
          borderRadius: 3,
          border: '1px solid', borderColor: 'cardBorder',
          bgcolor: 'tint',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography color="text.secondary">
            Week {match.week} • {formatDate(match.scheduled_at, true)}
            {match.venue ? ` • ${match.venue}` : ''}
          </Typography>
          <StatusChip status={match.status} />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ flex: 1, textAlign: 'right' }}>
            <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: home ? home.primary_color : 'grey', ml: 'auto', mb: 1 }} />
            <Typography variant="h5">{home ? home.name : 'TBD'}</Typography>
          </Box>
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="h2" sx={{ fontWeight: 900, color: match.status === 'live' ? 'primary.main' : 'inherit' }}>
              {match.status === 'scheduled' ? 'vs' : `${match.home_score} : ${match.away_score}`}
            </Typography>
            {match.status === 'scheduled' && (
              <Typography variant="body2" color="text.secondary">
                {match.scheduled_at
                  ? new Date(match.scheduled_at).toLocaleString(undefined, { hour: '2-digit', minute: '2-digit' })
                  : ''}
              </Typography>
            )}
          </Box>
          <Box sx={{ flex: 1, textAlign: 'left' }}>
            <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: away ? away.primary_color : 'grey', mb: 1 }} />
            <Typography variant="h5">{away ? away.name : 'TBD'}</Typography>
          </Box>
        </Box>
        <SharedMatchClock match={match} />
      </Paper>

      <MatchVenueCard key={match.id} match={match} />

      <Grid container spacing={3} sx={{ mt: 1 }}>
        <Grid size={{ xs: 12 }}>
          <GlassCard title="Match events">
            {events.length === 0 ? (
              <EmptyState message={match.status === 'scheduled' ? 'The match has not started yet.' : 'No events recorded yet.'} />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                {events.map((ev) => {
                  const team = teams.find((t) => t.id === ev.team_id);
                  return (
                    <Box
                      key={ev.id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        py: 1,
                        borderBottom: '1px solid', borderColor: 'cardBorder',
                      }}
                    >
                      <Typography sx={{ width: 44, fontWeight: 800, color: 'text.secondary' }}>
                        {ev.minute != null ? `${ev.minute}'` : '—'}
                      </Typography>
                      <Typography sx={{ fontSize: 20 }}>{EVENT_ICONS[ev.event_type] || '📝'}</Typography>
                      {team && <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: team.primary_color }} />}
                      <Box sx={{ minWidth: 0 }}><Typography sx={{ textDecoration: ev.cancelled_at ? 'line-through' : 'none', opacity: ev.cancelled_at ? 0.6 : 1 }}>{ev.description || ev.event_type.replace('_', ' ')}</Typography>{ev.cancelled_at && <Typography variant="caption" color="error">Cancelled — {ev.cancellation_reason}</Typography>}</Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </GlassCard>
        </Grid>
      </Grid>
    </Box>
  );
}
