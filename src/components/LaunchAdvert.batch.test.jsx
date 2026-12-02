import React, { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LaunchAdvert from './LaunchAdvert';
import supabase from '../lib/supabase';

jest.mock('../lib/supabase', () => ({ __esModule: true, default: { from: jest.fn() } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'test-fan' }, loading: false }) }));
jest.mock('@mui/material/useMediaQuery', () => ({ __esModule: true, default: () => false }));
jest.mock('@mui/material/Dialog', () => ({ __esModule: true, default: ({ children }) => <div role="dialog">{children}</div> }));

let root, container;
const adverts = [
  { id: 'a', title: 'First', alt: 'First poster', url: 'https://example.com/a.jpg', enabled: true },
  { id: 'b', title: 'Second', alt: 'Second poster', url: 'https://example.com/b.jpg', enabled: true },
];
const dialog = () => container.querySelector('[role="dialog"]');
const image = () => container.querySelector('img');
const tick = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const render = async (ready = true) => { await act(async () => { root.render(<StrictMode><LaunchAdvert appReady={ready} /></StrictMode>); }); };
const imageLoaded = () => act(() => image().dispatchEvent(new Event('load', { bubbles: true })));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  localStorage.clear();
  supabase.from.mockImplementation(() => ({ select: () => ({ then: (resolve, reject) => Promise.resolve({ data: [{ key: 'adverts', value: JSON.stringify(adverts) }], error: null }).then(resolve, reject) }) }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); jest.useRealTimers(); delete global.IS_REACT_ACT_ENVIRONMENT; });

test('thenable query works and three seconds start after image load under StrictMode', async () => {
  await render(); expect(dialog()).not.toBeNull();
  await tick(2000); expect(dialog()).not.toBeNull();
  imageLoaded(); await tick(2999); expect(dialog()).not.toBeNull();
  await tick(1); expect(dialog()).toBeNull();
  expect(localStorage.getItem('fcb-launch-ad-rotation')).toBe('1');
});
test('Skip immediately closes the advert and rerendering does not reopen it', async () => {
  await render(false);
  act(() => container.querySelector('button').click());
  expect(dialog()).toBeNull(); await render(true); expect(dialog()).toBeNull();
});
test('while the page loads adverts rotate, then dismiss when ready', async () => {
  await render(false); imageLoaded(); await tick(3000);
  expect(image().getAttribute('src')).toBe(adverts[1].url);
  await render(true); expect(dialog()).toBeNull();
});
test('broken images are skipped and exhausting images removes the dialog', async () => {
  await render(false);
  act(() => image().dispatchEvent(new Event('error')));
  expect(image().getAttribute('src')).toBe(adverts[1].url);
  act(() => image().dispatchEvent(new Event('error')));
  expect(dialog()).toBeNull();
});
test('a stalled image times out safely', async () => {
  await render(false); await tick(8000); await tick(8000);
  expect(dialog()).toBeNull();
});
test('query rejection does not render or throw an advert', async () => {
  supabase.from.mockImplementation(() => ({ select: () => Promise.reject(new Error('offline')) }));
  await render(); expect(dialog()).toBeNull();
});
