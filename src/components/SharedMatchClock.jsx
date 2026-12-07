import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import useMatchClock from '../hooks/useMatchClock';

export function MatchClockDisplay({ clock, syncing, error, compact = false }) {
  if (!clock && !syncing && !error) return null;
  return <Box data-match-clock sx={{ textAlign: 'center', mt: compact ? 1 : 2 }}>
    {clock?.main && <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'baseline', flexWrap: 'wrap', fontVariantNumeric: 'tabular-nums' }}>
      <Typography component="span" data-clock-main sx={{ fontWeight: 900, fontSize: compact ? 22 : { xs: 34, sm: 44 }, lineHeight: 1.2, color: 'text.primary' }}>{clock.main}</Typography>
      {clock.added !== null && <Typography component="span" data-clock-added sx={{ fontWeight: 900, fontSize: compact ? 20 : { xs: 28, sm: 36 }, color: 'primary.main' }}>+{clock.added}</Typography>}
    </Box>}
    <Typography variant={compact ? 'caption' : 'body2'} sx={{ fontWeight: 700 }}>
      {clock?.label || (syncing ? 'Syncing match clock…' : 'Clock unavailable — reconnecting')}
    </Typography>
    {error && clock && <Typography variant="caption" display="block" color="warning.main">Reconnecting — timing may have changed</Typography>}
  </Box>;
}
export default function SharedMatchClock({ match, compact = false }) {
  return <MatchClockDisplay {...useMatchClock(match)} compact={compact} />;
}
