import React, { useCallback, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import PageHeader from '../../components/PageHeader';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import MatchCard from '../../components/MatchCard';
import EmptyState from '../../components/EmptyState';
import supabase from '../../lib/supabase';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import useMatchUpdates from '../../hooks/useMatchUpdates';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'finished', label: 'Finished' },
];

export default function Matches() {
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState('all');

  const loadGeneration = useRef(0);
  const load = useCallback(() => {
    const generation = ++loadGeneration.current;
    return Promise.all([supabase.from('teams').select('*'), supabase.from('matches').select('*')]).then(([t, m]) => {
      if (generation !== loadGeneration.current) return;
      if (t.error || m.error) { setLoaded(true); return false; }
      setTeams(t.data || []);
      setMatches(m.data || []);
      setLoaded(true);
      return true;
    }).catch(() => { setLoaded(true); return false; });
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useAutoRefresh(load, 15000);
  const updatesDelayed = useMatchUpdates(load);

  if (!loaded) return <LoadingSpinner message="Loading matches…" />;

  let filtered = matches;
  if (filter === 'live') filtered = matches.filter((m) => m.status === 'live');
  if (filter === 'upcoming') filtered = matches.filter((m) => m.status === 'scheduled');
  if (filter === 'finished') filtered = matches.filter((m) => m.status === 'finished');

  const weeks = [...new Set(filtered.map((m) => m.week))].sort((a, b) => a - b);

  return (
    <Box>
      {updatesDelayed && <Alert severity="warning" sx={{ mb:2 }}>Live updates are reconnecting. Changes may be delayed; automatic refresh will catch up when connected.</Alert>}

      <PageHeader
        title="Matches"
        subtitle="Full season schedule, live scores and results"
        action={
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            {FILTERS.map((f) => (
              <Chip
                key={f.id}
                label={f.label}
                onClick={() => setFilter(f.id)}
                color={filter === f.id ? 'primary' : 'default'}
                variant={filter === f.id ? 'filled' : 'outlined'}
              />
            ))}
          </Box>
        }
      />

      {filtered.length === 0 && <EmptyState message="No matches for this filter." />}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {weeks.map((week) => (
          <GlassCard key={week} title={`Week ${week}`}>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              {filtered
                .filter((m) => m.week === week)
                .sort((a, b) => (a.scheduled_at ? new Date(a.scheduled_at) : Infinity) - (b.scheduled_at ? new Date(b.scheduled_at) : Infinity))
                .map((m) => (
                  <MatchCard key={m.id} match={m} teams={teams} />
                ))}
            </Box>
          </GlassCard>
        ))}
      </Box>
    </Box>
  );
}
