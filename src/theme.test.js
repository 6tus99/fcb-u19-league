import { getContrastRatio, getLuminance } from '@mui/material/styles';
import { buildTheme } from './theme';

test.each(['light', 'dark'])('%s palette has readable surface, header and action colours', (mode) => {
  const { palette: p } = buildTheme(mode);
  expect(getContrastRatio(p.text.primary, p.background.paper)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(p.text.secondary, p.background.paper)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(p.headerText, p.appbar)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(p.primary.main, p.background.paper)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(p.primary.contrastText, p.primary.main)).toBeGreaterThanOrEqual(4.5);
  expect(p.background.paper).not.toBe('#ffffff');
});
test('light and dark surfaces are distinct without removing brand colours', () => {
  const light = buildTheme('light'), dark = buildTheme('dark');
  expect(light.palette.background.paper).not.toBe(dark.palette.background.paper);
  expect(light.palette.appbar).not.toBe(dark.palette.appbar);
  expect(light.components.MuiButton.defaultProps.disableElevation).toBe(true);
});

 test('daylight surfaces are substantially brighter than night, with inverted text', () => {
  const day = buildTheme('light').palette, night = buildTheme('dark').palette;
  expect(getLuminance(day.background.paper) - getLuminance(night.background.paper)).toBeGreaterThan(.4);
  expect(getLuminance(day.text.primary)).toBeLessThan(.1);
  expect(getLuminance(night.text.primary)).toBeGreaterThan(.8);
});
