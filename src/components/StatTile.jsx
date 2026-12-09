import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';

const TONES = {
  green: { light: '#76a52e', dark: '#a3d15e' },
  blue: { light: '#17276a', dark: '#8fa3e8' },
  amber: { light: '#ca8a04', dark: '#facc15' },
  red: { light: '#dc2626', dark: '#f87171' },
  slate: { light: '#475569', dark: '#94a3b8' },
};

export default function StatTile({ icon, label, value, sub, tone = 'green', to, onClick }) {
  const theme = useTheme();
  const fg = TONES[tone][theme.palette.mode];
  return (
    <Box
      component={to ? RouterLink : onClick ? 'button' : 'div'}
      to={to}
      type={onClick && !to ? 'button' : undefined}
      onClick={onClick}
      aria-label={to || onClick ? `${label}: ${value}` : undefined}
      sx={{
        display: 'flex',
        width: '100%', minWidth: 0, boxSizing: 'border-box', textAlign: 'left', font: 'inherit',
        cursor: to || onClick ? 'pointer' : 'default',
        '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        alignItems: 'center',
        gap: { xs: 1, sm: 2 },
        p: { xs: 1.5, sm: 2.5 },
        borderRadius: 3.5,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'cardBorder',
        boxShadow:
          theme.palette.mode === 'dark'
            ? '0 8px 22px rgba(2, 6, 23, 0.45)'
            : '0 1px 2px rgba(15,23,42,0.05)',
        textDecoration: 'none',
        color: 'inherit',
        transition: 'transform .18s ease, box-shadow .18s ease, border-color .18s ease',
        height: '100%',
        ...((to || onClick)
          ? {
              '&:hover': {
                transform: 'translateY(-3px)',
                boxShadow: `0 14px 30px ${alpha(fg, 0.22)}`,
                borderColor: alpha(fg, 0.45),
              },
            }
          : {}),
      }}
    >
      <Box
        sx={{
          width: { xs: 34, sm: 52 },
          height: { xs: 34, sm: 52 },
          borderRadius: 3,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: alpha(fg, 0.12),
          color: fg,
          flexShrink: 0,
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.15, fontSize: { xs: 19, sm: 24 }, overflowWrap: 'anywhere' }}>
          {value}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
          {label}
        </Typography>
        {sub && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {sub}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
