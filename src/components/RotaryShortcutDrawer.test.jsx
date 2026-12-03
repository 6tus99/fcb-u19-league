import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RotaryShortcutDrawer from './RotaryShortcutDrawer';
import { ThemeProvider, createTheme } from '@mui/material/styles';
const testTheme = createTheme({ components: { MuiButtonBase: { defaultProps: { disableRipple: true } } } });

let host, root, actions, toggle;
const click = (element) => act(() => element.click());
const byLabel = (label) => host.querySelector(`[aria-label="${label}"]`);
const key = (value) => act(() => byLabel('Choose a shortcut').dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true })));
const selected = () => host.querySelector('[data-rotary-item][aria-pressed="true"]');
function render(open = true) {
  const items = ['Messages', 'Notifications', 'Betting', 'Pa-Stand', 'Future shortcut'].map((label, index) => ({ id: String(index), label, icon: <span>{index}</span>, count: index === 0 ? 2 : 0, onActivate: actions[index] }));
  act(() => root.render(<ThemeProvider theme={testTheme}><RotaryShortcutDrawer open={open} onToggle={toggle} items={items} activityCount={2} /></ThemeProvider>));
}
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  actions = Array.from({length:5}, () => jest.fn()); toggle = jest.fn();
});
afterEach(async () => { await act(async () => { await Promise.resolve(); }); await act(async () => root.unmount()); host.remove(); jest.useRealTimers(); delete global.IS_REACT_ACT_ENVIRONMENT; });

test('closed drawer exposes only the toggle to keyboard users', () => {
  render(false);
  expect(byLabel('Show shortcuts').getAttribute('aria-expanded')).toBe('false');
  expect([...host.querySelectorAll('[data-rotary-item]')].every(el => el.tabIndex === -1)).toBe(true);
  click(byLabel('Show shortcuts')); expect(toggle).toHaveBeenCalledWith(true);
});
test('selection rotates but does not navigate until the chosen chamber is activated', () => {
  render(); expect(selected().getAttribute('data-rotary-item')).toBe('0');
  key('ArrowDown'); expect(selected().getAttribute('data-rotary-item')).toBe('1');
  expect(actions.every(action => action.mock.calls.length === 0)).toBe(true);
  click(selected()); expect(actions[1]).toHaveBeenCalledTimes(1);
});
test('next and previous selection reach future buttons and wrap around', () => {
  render(); key('ArrowUp'); expect(selected().getAttribute('data-rotary-item')).toBe('4');
  key('ArrowDown'); expect(selected().getAttribute('data-rotary-item')).toBe('0');
});
test('keyboard arrows select and Enter activates the centre chamber', () => {
  render(); const group=byLabel('Choose a shortcut');
  act(() => group.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
  expect(selected().getAttribute('data-rotary-item')).toBe('1');
  act(() => group.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
  expect(actions[1]).toHaveBeenCalledTimes(1);
});
test('waiting never rotates, hides or opens the cylinder automatically', () => {
  render(); act(() => jest.advanceTimersByTime(60000));
  expect(selected().getAttribute('data-rotary-item')).toBe('0'); expect(toggle).not.toHaveBeenCalled();
});
test('Escape requests closure', () => {
  render(); act(() => byLabel('Choose a shortcut').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  expect(toggle).toHaveBeenCalledWith(false);
});


test('centred toggle closes the drawer and the old selection panel is removed', () => {
  render(); click(byLabel('Hide shortcuts'));
  expect(toggle).toHaveBeenCalledWith(false);
  expect(byLabel('Spin shortcut wheel')).toBeNull();
  expect(byLabel('Next shortcut')).toBeNull();
  expect(byLabel('Previous shortcut')).toBeNull();
});

test('all three current shortcuts are visible and directly activate on tap', () => {
  const items = ['create', 'messages', 'betting'].map((id, index) => ({ id, label: id, icon: <span>{id}</span>, onActivate: actions[index] }));
  act(() => root.render(<ThemeProvider theme={testTheme}><RotaryShortcutDrawer open onToggle={toggle} items={items} /></ThemeProvider>));
  const buttons = [...host.querySelectorAll('[data-rotary-item]')];
  expect(buttons).toHaveLength(3);
  expect(buttons.every(button => button.tabIndex === 0 && button.getAttribute('aria-hidden') === 'false')).toBe(true);
  click(host.querySelector('[data-rotary-item="create"]'));
  expect(actions[0]).toHaveBeenCalledTimes(1);
});

test('closed handle keeps its crescent with no arrow or filled tab', () => {
  render(false);
  const handle = byLabel('Show shortcuts');
  expect(handle.querySelector('[data-crescent-handle]')).not.toBeNull();
  expect(handle.querySelector('[data-crescent-count-ball] circle')).not.toBeNull();
  expect([...handle.querySelectorAll('svg > path')].map(p => p.getAttribute('d'))).toEqual(['M27 4Q2 24 27 44', 'M27 4Q2 24 27 44']);
  expect(handle.querySelector('svg').getAttribute('fill')).toBe('none');
  click(handle); expect(toggle).toHaveBeenCalledWith(true);
});

test('unread number is drawn inside the enlarged closed crescent', () => {
  render(false);
  const count = host.querySelector('[data-crescent-handle] [data-crescent-count]');
  expect(count.textContent).toBe('2');
  expect(count.closest('#shortcut-tray-toggle')).not.toBeNull();
});

test('open drawer replaces crescent and number with only the centred close arrow', () => {
  render();
  expect(host.querySelector('[data-crescent-handle]')).toBeNull();
  expect(host.querySelector('[data-crescent-count]')).toBeNull();
  expect(host.querySelector('[data-open-drawer-arrow]')).not.toBeNull();
  click(byLabel('Hide shortcuts')); expect(toggle).toHaveBeenCalledWith(false);
});

test('the round count matches the bell colours without football markings', () => {
  render(false);
  const ball = host.querySelector('[data-crescent-count-ball]');
  expect(ball.querySelector('circle').getAttribute('fill')).toBe('#b4ed00');
  expect(ball.querySelector('path')).toBeNull();
  expect(ball.querySelector('[data-crescent-count]').getAttribute('fill')).toBe('#102139');
  expect(ball.querySelector('[data-crescent-count]').textContent).toBe('2');
  render(true);
  expect(host.querySelector('[data-crescent-count-ball]')).toBeNull();
  expect(host.querySelector('[data-open-drawer-arrow]')).not.toBeNull();
});
