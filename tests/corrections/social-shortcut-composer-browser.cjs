const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = 'https://placeholder.supabase.co';
const base = process.env.TEST_BASE_URL || 'http://localhost:8765';
const uid = '00000000-0000-0000-0000-000000000001';
const friend = '00000000-0000-0000-0000-000000000002';
const postId = '00000000-0000-4000-8000-000000000001';
const output = path.join(__dirname, 'artifacts');
const mockMediaImage = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="350" viewBox="0 0 600 350"><rect width="600" height="350" fill="#d1fae5"/><text x="300" y="190" text-anchor="middle" font-family="Arial" font-size="40" fill="#17276a">MOCK MEDIA PREVIEW</text></svg>');
fs.mkdirSync(output, { recursive: true });

async function openSession(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const state = {
    profile: { id: uid, role: 'fan', full_name: 'Test Fan', email: 'fan@example.com', points: 100 },
    posts: [{ id: postId, user_id: friend, body: 'Mocked existing post for layout checks', created_at: new Date().toISOString(), profiles: { full_name: 'League Friend', role: 'fan' } }],
    insertError: false,
    inserted: 0,
    mediaUploads: 0,
  };
  await context.addInitScript(({ uid }) => {
    localStorage.setItem('fcb-install-dismissed', '1');
    localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({
      access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.test',
      refresh_token: 'fake',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      expires_in: 86400,
      user: { id: uid, email: 'fan@example.com', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} },
    }));
  }, { uid });
  await context.routeWebSocket(/\/realtime\/v1\/websocket/, socket => socket.onMessage(() => {}));
  await context.route(api + '/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.includes('/rpc/')) return route.fulfill({ contentType: 'application/json', body: '100' });
    if (url.pathname.includes('/storage/v1/object/public/social-media/')) {
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: mockMediaImage });
    }
    if (url.pathname.includes('/storage/v1/object/social-media/')) {
      state.mediaUploads += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: url.pathname }) });
    }
    const table = url.pathname.split('/rest/v1/')[1];
    if (table === 'posts' && request.method() === 'POST') {
      if (state.insertError) return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'Mock post rejected' }) });
      const body = request.postDataJSON();
      state.inserted += 1;
      state.posts.unshift({ ...body, id: `new-${state.inserted}`, created_at: new Date().toISOString(), profiles: { full_name: 'Test Fan', role: 'fan' } });
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([]) });
    }

    let rows = [];
    if (table === 'profiles') rows = [state.profile, { id: friend, full_name: 'League Friend', role: 'fan' }];
    if (table === 'league_settings') rows = [{ key: 'league_name', value: 'Test League' }, { key: 'adverts', value: '[]' }];
    if (table === 'posts') rows = state.posts;
    if (table === 'post_likes' || table === 'post_comments' || table === 'post_reactions' || table === 'teams' || table === 'matches' || table === 'news' || table === 'messages' || table === 'pending_role_changes') rows = [];
    rows = rows.filter(row => [...url.searchParams].every(([key, value]) => {
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('in.(')) return value.slice(4, -1).split(',').includes(String(row[key]));
      if (value === 'is.null') return row[key] == null;
      return true;
    }));
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-expose-headers': 'content-range', 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
      body: request.method() === 'HEAD' ? '' : JSON.stringify(rows),
    });
  });
  return { context, page: await context.newPage(), state };
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  let current;
  const errors = [];
  try {
    current = await openSession(browser);
    let { page, state } = current;
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/social');
    await page.getByText('Mocked existing post for layout checks', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Create post', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Open Messages', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Betting board', exact: true }).waitFor();
    const revealCreatePost = async () => {
      const tray = page.locator('#shortcut-tray-toggle');
      if (await tray.getAttribute('aria-expanded') === 'false') await tray.click();
      await page.getByRole('button', { name: 'Create post', exact: true }).click();
    };

    for (const theme of ['light', 'dark']) {
      const switchLabel = theme === 'light' ? 'Switch to light theme' : 'Switch to dark theme';
      const switchButton = page.getByRole('button', { name: switchLabel, exact: true });
      if (await switchButton.count()) await switchButton.click();
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const [plus, messages, betting] = await Promise.all([
          page.locator('[data-create-post-shortcut]').boundingBox(),
          page.locator('[data-community-shortcut]').boundingBox(),
          page.locator('[data-betting-shortcut]').boundingBox(),
        ]);
        assert.ok(plus && messages && betting);
        assert.ok(plus.y + plus.height <= messages.y, `plus sits above Messages at ${width}px`);
        assert.ok(messages.y + messages.height <= betting.y, `Messages sits above Betting at ${width}px`);
        for (const rect of [plus, messages, betting]) assert.ok(rect.x >= 0 && rect.x + rect.width <= width, `shortcut stays in viewport at ${width}px`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no page overflow at ${theme} ${width}px`);
        const card = page.locator('[data-post-actions]');
        const actions = await card.boundingBox();
        const cardBox = await page.locator(`[data-post-card="${postId}"]`).boundingBox();
        assert.ok(actions && cardBox && actions.x >= cardBox.x && actions.x + actions.width <= cardBox.x + cardBox.width, `post actions remain within card at ${width}px`);
        if (width === 375) await page.screenshot({ path: path.join(output, `shortcut-expanded-375-${theme}.png`), fullPage: false });
        console.log(`PASS ${theme} ${width}px: populated post, plus/Messages/Betting stack and no horizontal overflow`);
      }
    }

    await page.setViewportSize({ width: 375, height: 844 });
    const showShortcuts = page.getByRole('button', { name: 'Show shortcuts', exact: true });
    if (await showShortcuts.count()) await showShortcuts.click();
    await revealCreatePost();
    const composer = page.getByRole('dialog', { name: 'Create a post' });
    await composer.waitFor();
    const draft = composer.getByPlaceholder("What's happening in the league?");
    await draft.fill('Draft stays when the composer closes');
    const composerFile = page.locator('input[type="file"]').first();
    await composer.getByRole('button', { name: 'Photo', exact: true }).click();
    await composerFile.setInputFiles({ name: 'post-photo.png', mimeType: 'image/png', buffer: Buffer.from('photo fixture') });
    await composer.locator('img[alt="preview"]').waitFor();
    await page.screenshot({ path: path.join(output, 'social-composer-open-375.png'), fullPage: false });
    await composer.getByRole('button', { name: 'Close', exact: true }).click();
    await composer.waitFor({ state: 'hidden' });
    await revealCreatePost();
    await composer.waitFor();
    assert.equal(await composer.getByPlaceholder("What's happening in the league?").inputValue(), 'Draft stays when the composer closes');
    state.insertError = true;
    await composer.getByRole('button', { name: 'Post', exact: true }).click();
    await page.getByText('Mock post rejected', { exact: true }).waitFor();
    assert.equal(await draft.inputValue(), 'Draft stays when the composer closes');
    await composer.locator('img[alt="preview"]').waitFor();
    assert.equal(await composer.isVisible(), true);
    state.insertError = false;
    await composer.getByRole('button', { name: 'Video', exact: true }).click();
    await composerFile.setInputFiles({ name: 'post-video.mp4', mimeType: 'video/mp4', buffer: Buffer.from('video fixture') });
    await composer.locator('video').waitFor();
    await composer.getByRole('button', { name: 'Post', exact: true }).click();
    await composer.waitFor({ state: 'hidden' });
    await page.getByText('Draft stays when the composer closes', { exact: true }).waitFor();
    assert.equal(state.inserted, 1);
    assert.equal(state.mediaUploads, 2);
    assert.equal(state.posts[0].media_type, 'video');
    await revealCreatePost();
    await composer.waitFor();
    await composer.getByPlaceholder("What's happening in the league?").fill('Draft to discard');
    await composer.getByRole('button', { name: 'Discard draft', exact: true }).click();
    await composer.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Create post', exact: true }).click();
    await composer.waitFor();
    assert.equal(await composer.getByPlaceholder("What's happening in the league?").inputValue(), '');
    await composer.getByRole('button', { name: 'Close', exact: true }).click();
    console.log('PASS composer: accessible opening, draft retention on close, failed-post retention and successful clear/close');

    await page.goto(base + '/news');
    await page.waitForTimeout(3100);
    const toggle = page.getByRole('button', { name: 'Show shortcuts', exact: true });
    await toggle.waitFor();
    assert.equal(await page.locator('[data-create-post-shortcut]').count(), 0, 'plus only appears on Social');
    assert.equal(await page.locator('[data-community-shortcut]').count(), 1);
    await toggle.click();
    assert.equal(await page.getByRole('button', { name: 'Hide shortcuts', exact: true }).getAttribute('aria-expanded'), 'true');
    await page.screenshot({ path: path.join(output, 'shortcut-tray-expanded-375.png'), fullPage: false });
    await page.waitForTimeout(3200);
    assert.equal(await page.locator('[data-community-shortcut]').getAttribute('aria-hidden'), 'false', 'manual tray remains open beyond the automatic timer');
    await page.getByRole('button', { name: 'Hide shortcuts', exact: true }).click();
    assert.equal(await page.locator('[data-community-shortcut]').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('[data-community-shortcut]').getAttribute('tabindex'), '-1');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(output, 'shortcut-tray-collapsed-375.png'), fullPage: false });
    await page.getByRole('heading').first().click({ force: true });
    await page.getByRole('link', { name: 'Open Pa-Stand', exact: true }).waitFor();
    await page.waitForTimeout(3100);
    assert.equal(await page.locator('[data-community-shortcut]').getAttribute('aria-hidden'), 'true');

    await page.goto(base + '/messages/' + friend);
    assert.equal(await page.locator('[data-community-shortcut]').count(), 0, 'open chats have no floating shortcuts');
    assert.equal(await page.locator('[data-betting-shortcut]').count(), 0, 'open chats keep Betting hidden');
    await page.goto(base + '/fan/betting');
    assert.equal(await page.locator('[data-betting-shortcut]').count(), 0, 'Betting page keeps its own shortcut hidden');
    console.log('PASS shortcut tray: manual open/close, aria state, hidden focus exclusion, activity timeout and route exclusions');
    assert.deepEqual(errors, []);
    console.log('PASS no uncaught browser errors');
  } catch (error) {
    if (current) {
      console.error((await current.page.locator('body').innerText()).slice(-5000));
      await current.page.screenshot({ path: path.join(output, 'social-shortcut-composer-failure.png'), fullPage: true });
    }
    throw error;
  } finally {
    if (current) await current.context.close();
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
