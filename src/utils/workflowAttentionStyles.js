import { alpha } from '@mui/material/styles';
// A gentle system-green pulse, never a flashing page or a visibility timer.
// The same information stays available as text and a steady border with reduced motion.
export const workflowAttentionStyles = theme => ({
  borderColor: theme.palette.primary.main,
  outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2,
  animation: 'dashboard-workflow-green 2.4s ease-in-out infinite',
  '@keyframes dashboard-workflow-green': {
    '0%,100%': { boxShadow: `0 0 0 0 ${alpha(theme.palette.primary.main, .1)}` },
    '50%': { boxShadow: `0 0 0 5px ${alpha(theme.palette.primary.main, .25)}, 0 0 18px ${alpha(theme.palette.primary.main, .2)}` },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, .2)}` },
});
