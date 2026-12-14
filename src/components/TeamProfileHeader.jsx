import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import TeamBadge from './TeamBadge';
import { teamImageUrl } from '../utils/teamBranding';

// Shared branding on both the public club profile and the manager's My Team.
// Editing controls are passed by their authorised parent; rendering never saves data.
export default function TeamProfileHeader({ team, row, rank, actions, children, showBio = false, headingComponent = 'h1' }) {
  const [coverFailed, setCoverFailed] = useState(false);
  useEffect(() => { setCoverFailed(false); }, [team.id, team.cover_path]);
  const cover = !coverFailed && teamImageUrl(team.cover_path);
  return <Paper data-team-profile-header={team.id} sx={{ mt: 1.5, mb: 3, overflow: 'hidden', borderRadius: 3, border: '1px solid', borderColor: 'cardBorder', bgcolor: 'background.paper' }}>
    <Box data-team-cover sx={{ position: 'relative', height: { xs: 180, sm: 260, md: 340 }, background: `linear-gradient(130deg, ${team.primary_color || '#17276a'}, #102147 85%)`, overflow: 'hidden' }}>
      {cover ? <Box component="img" src={cover} alt={`${team.name} cover photo`} onError={() => setCoverFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <Box aria-hidden sx={{ position: 'absolute', inset: 0, opacity: .24, backgroundImage: 'repeating-linear-gradient(120deg, transparent 0 52px, rgba(255,255,255,.12) 52px 104px)' }} />}
    </Box>
    <Box sx={{ px: { xs: 2, sm: 3, md: 4 }, pb: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mt: { xs: -6, sm: -8 }, position: 'relative' }}>
        <Box sx={{ borderRadius: '50%', border: '5px solid', borderColor: 'background.paper', bgcolor: 'background.paper' }}><TeamBadge team={team} size={{ xs: 112, sm: 152 }} /></Box>
        {actions && <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: .5, minWidth: 0 }}>{actions}</Box>}
      </Box>
      <Typography component={headingComponent} sx={{ mt: 1.5, fontSize: { xs: 28, sm: 36, md: 44 }, fontWeight: 900, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{team.name}</Typography>
      <Typography color="text.secondary" sx={{ mt: .5, fontWeight: 700 }}>{team.short_name} · Under-19 football club</Typography>
      {(team.city || team.stadium) && <Typography sx={{ display: 'flex', alignItems: 'center', gap: .5, mt: 1, overflowWrap: 'anywhere' }}><PlaceRounded fontSize="small" />{[team.city, team.stadium].filter(Boolean).join(' · ')}</Typography>}
      {showBio && team.profile_bio && <Typography sx={{ mt: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{team.profile_bio}</Typography>}
      {row && <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: .5, mt: 1.5 }}>
        {rank > 0 && <Typography sx={{ fontWeight: 800 }}>#{rank} in league</Typography>}
        <Typography sx={{ fontWeight: 800, color: 'primary.main' }}>{row.Pts} points</Typography>
        <Typography>{row.P} played · {row.W} wins · {row.D} draws · {row.L} losses</Typography>
      </Box>}
    </Box>
    {children}
  </Paper>;
}
