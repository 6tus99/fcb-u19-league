import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import LaunchAdvert from './LaunchAdvert';
import supabase from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  __esModule: true,
  default: { from: jest.fn() },
}));

jest.mock('@mui/material/useMediaQuery', () => () => false);

const adverts = [
  {
    id: 'one',
    title: 'First poster',
    alt: 'First poster description',
    url: 'https://cdn.example/one.png',
    enabled: true,
    order: 0,
  },
  {
    id: 'two',
    title: 'Second poster',
    alt: 'Second poster description',
    url: 'https://cdn.example/two.png',
    enabled: true,
    order: 1,
  },
  {
    id: 'disabled',
    title: 'Disabled poster',
    alt: 'Disabled description',
    url: 'https://cdn.example/off.png',
    enabled: false,
    order: 2,
  },
];

let root;
let host;

function mockSettings(
  result = {
    data: [
      {
        key: 'adverts',
        value: JSON.stringify(adverts),
      },
    ],
    error: null,
  }
) {
  supabase.from.mockReturnValue({
    select: jest.fn().mockResolvedValue(result),
  });
}

async function renderLaunch(appReady = false) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);

  await act(async () => {
    root.render(<LaunchAdvert appReady={appReady} />);
    await Promise.resolve();
  });
}

function unmountLaunch() {
  if (root) {
    act(() => root.unmount());
  }

  host?.remove();
  root = null;
  host = null;
}

const dialog = () =>
  document.body.querySelector('[role="dialog"]');

const heading = () =>
  document.body.querySelector('#launch-ad-description')
    ?.textContent;

const advance = (time) =>
  act(() => {
    jest.advanceTimersByTime(time);
  });

// The test environment does not download images.
// Simulate the event a browser fires when the poster loads.
function loadCurrentImage() {
  const image = dialog()?.querySelector('img');

  expect(image).not.toBeNull();
  expect(image).toBeDefined();

  act(() => {
    image.dispatchEvent(new Event('load'));
  });
}

function failCurrentImage() {
  const image = dialog()?.querySelector('img');

  expect(image).not.toBeNull();
  expect(image).toBeDefined();

  act(() => {
    image.dispatchEvent(new Event('error'));
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  supabase.from.mockReset();
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  unmountLaunch();
  jest.useRealTimers();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

test(
  'labels the launch dialog, rotates while loading, and Skip dismisses immediately',
  async () => {
    mockSettings();
    await renderLaunch(false);

    expect(dialog()).not.toBeNull();
    expect(document.body.textContent).toContain(
      'Advertisement'
    );
    expect(heading()).toBe('First poster');

    loadCurrentImage();

    advance(2999);
    expect(heading()).toBe('First poster');

    advance(1);
    expect(heading()).toBe('Second poster');

    loadCurrentImage();

    advance(3000);
    expect(heading()).toBe('First poster');

    const skip = [
      ...document.body.querySelectorAll('button'),
    ].find((button) =>
      button.textContent.includes('Skip advertisement')
    );

    act(() => skip.click());

    expect(dialog()).toBeNull();
  }
);

test(
  'auto-dismiss waits for readiness and three seconds after the image loads',
  async () => {
    mockSettings();
    await renderLaunch(true);

    // Time before image loading must not count as viewing time.
    advance(2000);
    expect(dialog()).not.toBeNull();

    loadCurrentImage();

    advance(2999);
    expect(dialog()).not.toBeNull();

    advance(1);
    expect(dialog()).toBeNull();
  }
);

test(
  'moves past broken advert images and exits when all enabled images fail',
  async () => {
    mockSettings();
    await renderLaunch(false);

    failCurrentImage();
    expect(heading()).toBe('Second poster');

    failCurrentImage();
    expect(dialog()).toBeNull();
  }
);

test(
  'a broken first image still gives the remaining poster three seconds after loading',
  async () => {
    mockSettings();
    await renderLaunch(true);

    failCurrentImage();
    expect(heading()).toBe('Second poster');

    advance(1000);
    expect(dialog()).not.toBeNull();

    loadCurrentImage();

    advance(2999);
    expect(dialog()).not.toBeNull();

    advance(1);
    expect(dialog()).toBeNull();
  }
);

test(
  'fetch failure and an empty enabled list do not show or retain the launch dialog',
  async () => {
    mockSettings({
      data: null,
      error: new Error('offline'),
    });

    await renderLaunch(false);
    expect(dialog()).toBeNull();

    unmountLaunch();

    mockSettings({
      data: [
        {
          key: 'adverts',
          value: JSON.stringify(
            adverts.map((advert) => ({
              ...advert,
              enabled: false,
            }))
          ),
        },
      ],
      error: null,
    });

    await renderLaunch(false);
    expect(dialog()).toBeNull();
  }
);

test(
  'uses a different starting advert on a new app mount',
  async () => {
    mockSettings();
    await renderLaunch(false);

    expect(heading()).toBe('First poster');

    unmountLaunch();
    await renderLaunch(false);

    expect(heading()).toBe('Second poster');
  }
);
