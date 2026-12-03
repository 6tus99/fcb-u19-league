import { createTheme } from '@mui/material/styles';

// Reference palette: midnight navy, blue cards and electric lime.
// Day mode uses blue daylight surfaces and navy ink; night retains midnight navy. Theme changes never alter routes, data or permissions.
export function buildTheme(mode) {
  const dark = mode === 'dark';
  const ink = dark ? '#f2f5ff' : '#102b48';
  const secondaryInk = dark ? '#a6b3ce' : '#324f68';
  const line = dark ? 'rgba(124,151,206,.24)' : 'rgba(156,185,226,.35)';
  const paper = dark ? '#101e40' : '#b1cadc';
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#b4ed00' : '#305320', contrastText: dark ? '#0b162d' : '#ffffff' },
      secondary: { main: dark ? '#a6d64c' : '#375c26', contrastText: dark ? '#0b162d' : '#ffffff' },
      error: { main: dark ? '#ffaaa3' : '#982c34' },
      success: { main: dark ? '#b4ed00' : '#305320' },
      warning: { main: dark ? '#f0cc80' : '#714b06' },
      info: { main: dark ? '#b0d2ed' : '#204a71' },
      divider: line,
      cardBorder: line,
      background: { default: dark ? '#060e23' : '#91b3cc', paper },
      text: { primary: ink, secondary: secondaryInk, disabled: dark ? '#8190b0' : '#95a9c6' },
      appbar: dark ? '#080f27' : '#bfd3e2',
      tint: paper,
      tintHover: dark ? '#192d50' : '#a3bfd3',
      headerText: dark ? '#f0f5fa' : '#102b48',
      headerIcon: dark ? '#e3edf5' : '#102b48',
      action: { hover: dark ? 'rgba(172,207,143,.10)' : 'rgba(181,216,239,.12)',
        selected: dark ? 'rgba(168,210,103,.16)' : 'rgba(180,237,0,.18)' },
    },
    typography: {
      fontFamily: '"Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      h4: { fontWeight: 700, letterSpacing: '-.5px' },
      h5: { fontWeight: 700, letterSpacing: '-.25px' },
      h6: { fontWeight: 650, lineHeight: 1.4 },
      button: { textTransform: 'none', fontWeight: 650 },
      body1: { lineHeight: 1.6 }, body2: { lineHeight: 1.55 },
    },
    shape: { borderRadius: 14 },
    components: {
      MuiCssBaseline: { styleOverrides: { body: { WebkitFontSmoothing: 'antialiased' },
        '::selection': { backgroundColor: '#b4ed00', color: '#0b162d' } } },
      MuiAppBar: { styleOverrides: { root: { borderBottom: '1px solid rgba(175,204,163,.25)',
        boxShadow: '0 4px 16px rgba(3,15,30,.2)' } } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' },
        outlined: { borderColor: line },
        elevation1: { boxShadow: dark ? '0 5px 18px rgba(2,11,23,.24)' : '0 4px 14px rgba(19,43,62,.12)' } } },
      MuiCard: { styleOverrides: { root: { backgroundImage: 'none', border: `1px solid ${line}` } } },
      MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: {
        root: { textTransform: 'none', fontWeight: 650, borderRadius: 9 },
        outlined: { borderColor: dark ? '#7ea04b' : '#a1bb72' },
      } },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 10,
        backgroundColor: dark ? 'rgba(7,22,37,.28)' : 'rgba(27,65,96,.05)',
        '& .MuiOutlinedInput-notchedOutline': { borderColor: dark ? '#61779c' : '#8aa2c2' } } } },
      MuiTableCell: { styleOverrides: {
        root: { borderBottomColor: line },
        head: { backgroundColor: dark ? '#0b1834' : '#9cbbd1', color: ink, fontWeight: 700 },
      } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 650 } } },
      MuiDialog: { styleOverrides: { paper: { border: `1px solid ${line}`, boxShadow: '0 20px 60px rgba(0,10,25,.4)' } } },
      MuiMenu: { styleOverrides: { paper: { border: `1px solid ${line}` } } },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: '#0b162d', color: '#f0f5fa' } } },
    },
  });
}
const defaultTheme = buildTheme('dark');
export default defaultTheme;
