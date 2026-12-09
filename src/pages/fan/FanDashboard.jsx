import ActivityInbox from '../../components/ActivityInbox';
import { useAuth } from '../../context/AuthContext';
import { useActivityAttention } from '../../context/ActivityAttentionContext';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import GlassCard from '../../components/GlassCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import MatchCard from '../../components/MatchCard';
import EmptyState from '../../components/EmptyState';
import { computeStandings, formatDate } from '../../utils/standings';
import supabase from '../../lib/supabase';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import useMatchUpdates from '../../hooks/useMatchUpdates';
import { parseAdverts } from '../../utils/adverts';

export default function FanDashboard() {
  const { profile } = useAuth();
  const { dashboardUnread } = useActivityAttention();
  // Fans can receive team approval/link results without an activated role.
  // Keep these out of the ordinary bell, but don't strand their updates.
  const [showTeamUpdates, setShowTeamUpdates] = useState(false);
  useEffect(() => { if (dashboardUnread > 0) setShowTeamUpdates(true); }, [dashboardUnread]);
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [news, setNews] = useState([]);
  const [adverts, setAdverts] = useState([]);
  const [advertIndex, setAdvertIndex] = useState(0);
  const [failedAdvertIds, setFailedAdvertIds] = useState([]);
  const [advertSettingsError, setAdvertSettingsError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const loadGeneration = useRef(0);
  const load = useCallback(() => {
    const generation = ++loadGeneration.current;
    const safeQuery = (query) => Promise.resolve(query).catch((error) => ({ data: null, error }));
    return Promise.all([
      safeQuery(supabase.from('teams').select('*').order('name')),
      safeQuery(supabase.from('matches').select('*')),
      safeQuery(supabase.from('news').select('*').order('created_at', { ascending: false }).limit(3)),
      safeQuery(supabase.from('league_settings').select('key, value')),
    ]).then(([t, m, n, s]) => {
      if (generation !== loadGeneration.current) return;
      if (!t.error) setTeams(t.data || []);
      if (!m.error) setMatches(m.data || []);
      setNews(n.data || []);
      setAdverts(
        parseAdverts(s.data || []).filter((advert) => advert.enabled)
      );
      setAdvertSettingsError(Boolean(s.error));
      setLoaded(true);
      return !(t.error || m.error);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useAutoRefresh(load, 15000);
  const updatesDelayed = useMatchUpdates(load);

  const visibleAdverts = adverts.filter(
    (advert) => !failedAdvertIds.includes(advert.id)
  );

  const currentAdvert = visibleAdverts.length
    ? visibleAdverts[advertIndex % visibleAdverts.length]
    : null;

  useEffect(() => {
    if (
      visibleAdverts.length < 2 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }

    const timer = window.setInterval(
      () =>
        setAdvertIndex(
          (index) => (index + 1) % visibleAdverts.length
        ),
      5000
    );

    return () => window.clearInterval(timer);
  }, [visibleAdverts.length]);

  if (!loaded) {
    return <LoadingSpinner message="Loading the league…" />;
  }

  const liveMatches = matches.filter((m) => m.status === 'live');

  const scheduledMatches = matches
    .filter((m) => m.status === 'scheduled')
    .sort(
      (a, b) =>
        (a.scheduled_at ? new Date(a.scheduled_at) : Infinity) -
        (b.scheduled_at ? new Date(b.scheduled_at) : Infinity)
    );

  const now = new Date();

  const isToday = (d) => {
    const x = new Date(d);

    return (
      x.getFullYear() === now.getFullYear() &&
      x.getMonth() === now.getMonth() &&
      x.getDate() === now.getDate()
    );
  };

  // "Upcoming" = today's games (or the 3 nearest ones if nothing is on today);
  // "Next fixtures" = everything else still to play this season.
  const todaysMatches = scheduledMatches.filter((m) =>
    isToday(m.scheduled_at)
  );

  const upcomingMatches =
    todaysMatches.length > 0
      ? todaysMatches
      : scheduledMatches.slice(0, 3);

  const laterMatches = scheduledMatches.filter(
    (m) => !upcomingMatches.includes(m)
  );

  const top5 = computeStandings(matches, teams).slice(0, 5);

  return (
    <Box>
      {profile?.role === 'fan' && showTeamUpdates && <ActivityInbox channel="dashboard" roleHome="/fan" />}
      {updatesDelayed && <Alert severity="warning" sx={{ mb:2 }}>Live updates are reconnecting. Changes may be delayed; automatic refresh will catch up when connected.</Alert>}

      {/* Ad slot — sponsor banner placed by the league admin (League Settings). */}
      <Box sx={{ mb: 3 }}>
        {currentAdvert ? (
          <Box
            sx={{
              borderRadius: 3,
              overflow: 'hidden',
              border: 1,
              borderColor: 'cardBorder',
              boxShadow: '0 2px 12px rgba(15, 23, 42, 0.1)',
              bgcolor: 'background.paper',
            }}
          >
            <Box
              component={currentAdvert.link ? 'a' : 'div'}
              href={currentAdvert.link || undefined}
              target={currentAdvert.link ? '_blank' : undefined}
              rel={currentAdvert.link ? 'noreferrer' : undefined}
              aria-label={
                currentAdvert.link
                  ? `${currentAdvert.title} (opens in a new tab)`
                  : undefined
              }
              sx={{ display: 'block', bgcolor: '#fff' }}
            >
              <Box
                component="img"
                src={currentAdvert.url}
                alt={currentAdvert.alt}
                onError={() => {
                  setFailedAdvertIds((ids) =>
                    ids.includes(currentAdvert.id)
                      ? ids
                      : [...ids, currentAdvert.id]
                  );
                  setAdvertIndex(0);
                }}
                sx={{
                  width: '100%',
                  height: { xs: 220, sm: 300 },
                  display: 'block',
                  objectFit: 'contain',
                }}
              />
            </Box>

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                px: 1.5,
                py: 0.75,
              }}
            >
              <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {currentAdvert.title}
              </Typography>

              {visibleAdverts.length > 1 && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    size="small"
                    aria-label="Previous advertisement"
                    onClick={() =>
                      setAdvertIndex(
                        (index) =>
                          (index - 1 + visibleAdverts.length) %
                          visibleAdverts.length
                      )
                    }
                  >
                    Previous
                  </Button>

                  <Button
                    size="small"
                    aria-label="Next advertisement"
                    onClick={() =>
                      setAdvertIndex(
                        (index) =>
                          (index + 1) % visibleAdverts.length
                      )
                    }
                  >
                    Next
                  </Button>
                </Box>
              )}
            </Box>
          </Box>
        ) : (
          <Box
            sx={{
              borderRadius: 3,
              border: '1.5px dashed',
              borderColor: 'divider',
              bgcolor: 'tint',
              p: { xs: 3, md: 4 },
              textAlign: 'center',
            }}
          >
            <Typography
              sx={{
                fontWeight: 800,
                color: 'text.secondary',
              }}
            >
              {advertSettingsError
                ? 'Advertisements are temporarily unavailable.'
                : 'Your ad here'}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              {advertSettingsError
                ? 'The rest of the league home remains available.'
                : 'Sponsor slot — the league admin places ads in League Settings.'}
            </Typography>
          </Box>
        )}
      </Box>

      {liveMatches.length > 0 && <GlassCard title="Live now" accent="green" sx={{ mb:3 }}>
        <Box sx={{ display:'grid',gap:1.5,gridTemplateColumns:{ xs:'1fr',md:'1fr 1fr' } }}>
          {liveMatches.map(m => <MatchCard key={m.id} match={m} teams={teams} />)}
        </Box>
        <Typography variant="caption" display="block" sx={{ mt:1 }}>Open a match to follow every recorded match event.</Typography>
      </GlassCard>}

      <GlassCard
        title={
          todaysMatches.length > 0
            ? "Today's matches"
            : 'Upcoming matches'
        }
        accent="orange"
        sx={{ mb: 3 }}
        action={
          <Link
            component={RouterLink}
            to="/matches"
            variant="body2"
          >
            All matches
          </Link>
        }
      >
        {upcomingMatches.length === 0 ? (
          <EmptyState message="No matches scheduled." />
        ) : (
          <Box
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: {
                xs: '1fr',
                md: '1fr 1fr',
              },
            }}
          >
            {upcomingMatches.map((m) => (
              <MatchCard key={m.id} match={m} teams={teams} />
            ))}
          </Box>
        )}
      </GlassCard>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <GlassCard
            title="Next fixtures"
            accent="red"
            action={
              <Link
                component={RouterLink}
                to="/matches"
                variant="body2"
              >
                All matches
              </Link>
            }
          >
            {laterMatches.length === 0 ? (
              <EmptyState message="No further fixtures after the upcoming ones." />
            ) : (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                }}
              >
                {laterMatches.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    teams={teams}
                  />
                ))}
              </Box>
            )}
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <GlassCard
            title="Standings"
            accent="green"
            action={
              <Link
                component={RouterLink}
                to="/standings"
                variant="body2"
              >
                Full table
              </Link>
            }
            sx={{ mb: 3 }}
          >
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
              }}
            >
              {top5.map((r, i) => (
                <Box
                  key={r.team.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    px: 1,
                    py: 0.5,
                    borderRadius: 1.5,
                    bgcolor:
                      i === 0
                        ? 'rgba(250,204,21,0.08)'
                        : 'transparent',
                  }}
                >
                  <Typography
                    sx={{
                      width: 20,
                      fontWeight: 800,
                      color:
                        i === 0
                          ? 'secondary.main'
                          : 'text.secondary',
                    }}
                  >
                    {i + 1}
                  </Typography>

                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: r.team.primary_color,
                      flexShrink: 0,
                    }}
                  />

                  <Typography
                    sx={{ flex: 1, fontWeight: 600 }}
                    noWrap
                  >
                    {r.team.name}
                  </Typography>

                  <Typography
                    sx={{
                      fontWeight: 800,
                      color: 'primary.main',
                    }}
                  >
                    {r.Pts}
                  </Typography>
                </Box>
              ))}
            </Box>
          </GlassCard>

          <GlassCard
            title="Latest news"
            accent="yellow"
            action={
              <Link
                component={RouterLink}
                to="/news"
                variant="body2"
              >
                All news
              </Link>
            }
          >
            {news.length === 0 ? (
              <EmptyState message="No news yet." />
            ) : (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                }}
              >
                {news.map((n) => (
                  <Link
                    key={n.id}
                    component={RouterLink}
                    to={`/news/${n.id}`}
                    sx={{
                      textDecoration: 'none',
                      color: 'inherit',
                      '&:hover .news-title': {
                        color: 'primary.main',
                      },
                    }}
                  >
                    <Typography
                      className="news-title"
                      sx={{
                        fontWeight: 700,
                        transition: 'color .15s',
                      }}
                    >
                      {n.title}
                    </Typography>

                    <Typography
                      variant="caption"
                      color="text.secondary"
                    >
                      {formatDate(n.created_at)}
                    </Typography>
                  </Link>
                ))}
              </Box>
            )}
          </GlassCard>
        </Grid>
      </Grid>
    </Box>
  );
}
