import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';

// League sections share the pitch-green identity; alerts keep semantic colours.
const ACCENTS = {
  green: (t) => t.palette.primary.main,
  red: (t) => t.palette.error.main,
  yellow: (t) => t.palette.warning.main,
  blue: (t) => t.palette.info.main,
  orange: (t) => t.palette.primary.main,
};

export default function GlassCard({ title, action, children, sx, accent }) {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const baseShadow = dark
    ? '0 8px 24px rgba(2,12,24,.32), inset 0 1px 0 rgba(205,224,235,.05)'
    : '0 5px 16px rgba(15,38,59,.16)';
  const accentColor = accent && ACCENTS[accent] ? ACCENTS[accent](theme) : null;

  return (
    <Card
      sx={{
        bgcolor: 'tint',
        // dark mode: a soft blue glow from the top-left so cards read as
        // raised surfaces instead of flat patches
        backgroundImage: dark
          ? 'linear-gradient(145deg, rgba(51,83,155,.22), rgba(7,16,38,.25) 85%)'
          : 'linear-gradient(145deg, rgba(160,196,219,.12), rgba(38,79,111,.04) 85%)',
        border: '1px solid',
        borderColor: 'cardBorder',
        backdropFilter: 'blur(8px)',
        boxShadow: baseShadow,
        ...(sx || {}),
      }}
    >
      <CardContent>
        {(title || action) && (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            {title && (
              <Typography
                variant="h6"
                sx={accentColor ? { color: accentColor } : undefined}
              >
                {title}
              </Typography>
            )}
            {action}
          </Box>
        )}
        {children}
      </CardContent>
    </Card>
  );
}
