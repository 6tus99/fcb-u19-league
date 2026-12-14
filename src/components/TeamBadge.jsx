import React from 'react';
import Avatar from '@mui/material/Avatar';
import { readableTextOn } from '../utils/standings';
import { teamImageUrl } from '../utils/teamBranding';
export default function TeamBadge({ team, size = 48 }) {
  return <Avatar src={teamImageUrl(team?.logo_path)} alt={`${team?.name || 'Team'} logo`} sx={{ width: size, height: size, flexShrink: 0,
    bgcolor: team?.primary_color || '#17276a', color: readableTextOn(team?.primary_color || '#17276a'), fontSize: typeof size === 'number' ? Math.max(11, size * .27) : 24,
    fontWeight: 900, border: '2px solid', borderColor: 'divider', '& img': { objectFit: 'contain' } }}>
    {team?.short_name || team?.name?.slice(0, 3).toUpperCase() || 'FC'}
  </Avatar>;
}
