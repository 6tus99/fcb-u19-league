import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import StatusChip from './StatusChip';
import SharedMatchClock from './SharedMatchClock';
import { formatDate } from '../utils/standings';

export default function MatchCard({ match, teams }) {
  const home = teams.find((t) => t.id === match.home_team_id);
  const away = teams.find((t) => t.id === match.away_team_id);
  const isLive = match.status === 'live';
  const timeOnly = (iso) =>
    iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBC';

  return (
    <Card
      component={RouterLink}
      to={`/matches/${match.id}`}
      sx={{
        bgcolor: 'tint',
        border: '1px solid', borderColor: 'cardBorder',
        display: 'block',
        transition: 'all 0.15s ease',
        '&:hover': { transform: 'translateY(-2px)', borderColor: 'rgba(74,222,128,0.45)' },
      }}
    >
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0 }}>
            Week {match.week}
            {match.status === 'scheduled' && match.scheduled_at
              ? ` • ${formatDate(match.scheduled_at, false)} • ${timeOnly(match.scheduled_at)}`
              : ''}
          </Typography>
          <StatusChip status={match.status} />
        </Box>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, gap: { xs: 0.75, sm: 1 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flex: 1, justifyContent: { xs: 'flex-start', sm: 'flex-end' }, minWidth: 0 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: home ? home.primary_color : 'grey', flexShrink: 0 }} />
            <Typography sx={{ fontWeight: 700, fontSize: { xs: 15, sm: 16 } }} noWrap>
              {home ? home.name : 'TBD'}
            </Typography>
          </Box>
          <Box
            sx={{
              px: { xs: 0.75, sm: 1.25 },
              py: 0.5,
              borderRadius: 2,
              bgcolor: 'rgba(0,0,0,0.35)',
              border: '1px solid', borderColor: 'cardBorder',
              textAlign: 'center',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              alignSelf: { xs: 'center', sm: 'auto' },
            }}
          >
            <Typography sx={{ fontWeight: 800, fontSize: { xs: 14, sm: 16 }, color: isLive ? 'primary.main' : 'inherit' }}>
              {match.status === 'scheduled' ? timeOnly(match.scheduled_at) : `${match.home_score} – ${match.away_score}`}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flex: 1, minWidth: 0 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: away ? away.primary_color : 'grey', flexShrink: 0 }} />
            <Typography sx={{ fontWeight: 700, fontSize: { xs: 15, sm: 16 } }} noWrap>
              {away ? away.name : 'TBD'}
            </Typography>
          </Box>
        </Box>
        {isLive && <SharedMatchClock match={match} compact />}
        {match.venue && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1, textAlign: 'center' }}>
            {match.venue}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
