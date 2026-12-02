const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const api = 'https://placeholder.supabase.co';
const base = process.env.TEST_BASE_URL || 'http://localhost:8765';
const uid = '00000000-0000-0000-0000-000000000001';
const pin = '246810';
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=', 'base64');
const mockAdvertImage = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900"><rect width="600" height="900" fill="#eff6ff"/><rect x="28" y="28" width="544" height="844" rx="28" fill="none" stroke="#76a52e" stroke-width="12"/><text x="300" y="360" text-anchor="middle" font-family="Arial" font-size="54" font-weight="700" fill="#17276a">MOCK TEST</text><text x="300" y="440" text-anchor="middle" font-family="Arial" font-size="42" fill="#17276a">ADVERTISEMENT</text></svg>');
const output = path.join(__dirname, 'artifacts');
fs.mkdirSync(output, { recursive: true });
let persistedAdverts = null;

function makeState(role) {
  return {
    profile: { id: uid, role, full_name: `Test ${role}`, email: 'test@example.com', points: 200, team_id: null, dashboard_pin_hash: hash(`${uid}:${pin}`) },
    settings: [
      { key: 'league_name', value: 'Test League' },
      { key: 'ad_banner_url', value: `${api}/storage/v1/object/public/app-assets/legacy.png` },
      { key: 'ad_banner_link', value: 'https://legacy.example' },
      ...(persistedAdverts ? [{ key: 'adverts', value: persistedAdverts }] : []),
    ],
    failSave: false,
    failUpload: false,
    failSettingsRead: false,
    failImages: false,
    uploads: [],
    writes: 0,
  };
}

async function openSession(browser, role) {
  const state = makeState(role);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.addInitScript(({ uid }) => {
    localStorage.setItem('fcb-install-dismissed', '1');
    localStorage.setItem('fcb-theme', 'dark');
    localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({
      access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.test',
      refresh_token: 'fake',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      expires_in: 86400,
      user: { id: uid, email: 'test@example.com', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} },
    }));
  }, { uid });
  await context.routeWebSocket(/\/realtime\/v1\/websocket/, socket => socket.onMessage(() => {}));
  await context.route(api + '/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.includes('/storage/v1/object/public/app-assets/')) {
      if (state.failImages) return route.fulfill({ status: 404, body: 'mock broken image' });
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: mockAdvertImage });
    }
    if (url.pathname.includes('/storage/v1/object/app-assets/')) {
      state.uploads.push({ name: url.pathname, type: request.headers()['content-type'] });
      if (state.failUpload) return route.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ message: 'Mock storage quota reached' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: url.pathname }) });
    }
    if (url.pathname.includes('/rpc/')) return route.fulfill({ contentType: 'application/json', body: '200' });

    const table = url.pathname.split('/rest/v1/')[1];
    if (table === 'league_settings' && request.method() === 'GET' && state.failSettingsRead) {
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Mock settings read failure' }) });
    }
    if (table === 'league_settings' && ['POST', 'PATCH'].includes(request.method())) {
      state.writes += 1;
      if (state.failSave) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Mock settings save failure' }) });
      const body = request.postDataJSON();
      const entries = Array.isArray(body) ? body : [body];
      entries.forEach(({ key, value }) => {
        const found = state.settings.find(row => row.key === key);
        if (found) found.value = value;
        else state.settings.push({ key, value });
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(entries) });
    }

    let rows = [];
    if (table === 'profiles') rows = [state.profile];
    if (table === 'league_settings') rows = state.settings;
    if (table === 'teams' || table === 'matches' || table === 'news' || table === 'messages' || table === 'pending_role_changes') rows = [];
    rows = rows.filter(row => [...url.searchParams].every(([key, value]) => {
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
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
  const page = await context.newPage();
  return { context, page, state };
}

async function unlockAdmin(page) {
  await page.getByLabel('6-digit password').fill(pin);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByText('Advertisements', { exact: true }).waitFor();
}

async function addAdvert(page, title, filename) {
  await page.getByLabel('Upload advert image').setInputFiles({
    name: filename,
    mimeType: 'image/png',
    buffer: image,
  });
  await page.getByLabel('New advert title').fill(title);
  await page.getByLabel('New advert accessible image description').fill(`${title} full poster`);
  await page.getByLabel('New advert destination link (optional)').fill(`https://${title.toLowerCase().replace(/\s+/g, '-')}.example`);
  await page.getByRole('button', { name: 'Upload and add advert' }).click();
  await page.getByText('Image uploaded. Save advert changes to publish it.').waitFor();
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errors = [];
  let current;
  try {
    current = await openSession(browser, 'admin');
    let { page, state } = current;
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/admin/settings');
    await unlockAdmin(page);
    await page.getByText('Existing single banner preserved.', { exact: false }).waitFor();
    await page.getByLabel('Upload advert image').setInputFiles({ name: 'invalid.gif', mimeType: 'image/gif', buffer: image });
    await page.getByText('Advert images must be PNG, JPEG or WebP.', { exact: true }).waitFor();
    assert.equal(state.uploads.length, 0);

    await page.getByLabel('Upload advert image').setInputFiles({ name: 'link-validation.png', mimeType: 'image/png', buffer: image });
    await page.getByLabel('New advert title').fill('Invalid link check');
    await page.getByLabel('New advert accessible image description').fill('Link validation poster');
    await page.getByLabel('New advert destination link (optional)').fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Upload and add advert' }).click();
    await page.getByText('Advert links must use a valid HTTP or HTTPS URL.', { exact: true }).waitFor();
    assert.equal(state.uploads.length, 0);

    await page.getByLabel('New advert destination link (optional)').fill('');
    state.failUpload = true;
    await page.getByRole('button', { name: 'Upload and add advert' }).click();
    await page.getByText(/Could not upload advert image: Mock storage quota reached/).waitFor();
    state.failUpload = false;
    await page.getByLabel('New advert title').fill('');
    await page.getByLabel('New advert accessible image description').fill('');

    await addAdvert(page, 'First poster', 'first.png');
    await page.screenshot({ path: path.join(output, 'admin-advert-manager.png'), fullPage: true });
    await page.getByRole('button', { name: 'Save advert changes' }).click();
    await page.getByText('Advert changes saved.', { exact: true }).waitFor();
    let stored = JSON.parse(state.settings.find(row => row.key === 'adverts').value);
    assert.equal(stored.length, 2);
    assert.equal(stored[0].id, 'legacy-ad-banner');
    assert.equal(state.settings.find(row => row.key === 'ad_banner_url').value.endsWith('/legacy.png'), true);

    await addAdvert(page, 'Second poster', 'second.png');
    await page.getByRole('button', { name: 'Move Second poster up' }).click();
    const firstSwitch = page.getByRole('switch', { name: 'Enabled' }).nth(2);
    await firstSwitch.uncheck();
    state.failSave = true;
    await page.getByRole('button', { name: 'Save advert changes' }).click();
    await page.getByText(/Could not save adverts: Mock settings save failure/).waitFor();
    state.failSave = false;
    await page.getByRole('button', { name: 'Save advert changes' }).click();
    await page.getByText('Advert changes saved.', { exact: true }).waitFor();
    stored = JSON.parse(state.settings.find(row => row.key === 'adverts').value);
    assert.deepEqual(stored.map(advert => advert.title), ['Sponsor', 'Second poster', 'First poster']);
    assert.equal(stored[2].enabled, false);
    assert.equal(state.uploads.length, 3);
    persistedAdverts = state.settings.find(row => row.key === 'adverts').value;
    console.log('PASS admin advert manager: legacy migration, upload validation, multiple adverts, ordering, disabled state and failed-save feedback');
    await current.context.close();

    current = await openSession(browser, 'fan');
    ({ page, state } = current);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/admin/settings');
    await page.waitForURL('**/fan');
    assert.equal(await page.getByText('Advertisements', { exact: true }).count(), 0);
    const accessLaunch = page.getByRole('dialog', { name: 'Advertisement' });
    if (await accessLaunch.count()) {
      await page.getByRole('button', { name: 'Skip advertisement' }).click();
      await accessLaunch.waitFor({ state: 'hidden' });
    }
    assert.equal(new URL(page.url()).pathname, '/fan');
    assert.equal(await page.getByText('Advertisements', { exact: true }).count(), 0);
    console.log('PASS advert management remains admin-only');

    await page.goto(base + '/fan');
    const launch = page.getByRole('dialog', { name: 'Advertisement' });
    await launch.waitFor();
    const launchTitle = await launch.locator('#launch-ad-description').innerText();
    assert.notEqual(launchTitle, 'First poster', 'disabled adverts do not launch');
    await page.screenshot({ path: path.join(output, 'launch-advert.png'), fullPage: false });
    await page.getByRole('button', { name: 'Skip advertisement' }).click();
    await launch.waitFor({ state: 'hidden' });
    await page.getByText('Upcoming matches', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Next advertisement', exact: true }).click();
    await page.getByText('Second poster', { exact: true }).waitFor();
    await page.goto(base + '/social');
    await page.getByRole('dialog', { name: 'Advertisement' }).waitFor({ state: 'hidden' });
    await page.goto(base + '/fan');
    await page.getByRole('dialog', { name: 'Advertisement' }).waitFor({ state: 'hidden' });
    console.log('PASS launch advert: enabled selection, visible Skip, Home advert controls and no route-change replay');
    await current.context.close();

    current = await openSession(browser, 'fan');
    ({ page, state } = current);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/fan');
    const firstTitle = await page.getByRole('dialog', { name: 'Advertisement' }).locator('#launch-ad-description').innerText();
    await page.getByRole('button', { name: 'Skip advertisement' }).click();
    await page.reload();
    const secondLaunch = page.getByRole('dialog', { name: 'Advertisement' });
    await secondLaunch.waitFor();
    const secondTitle = await secondLaunch.locator('#launch-ad-description').innerText();
    assert.notEqual(secondTitle, firstTitle, 'launch starting advert rotates');
    await page.waitForTimeout(3100);
    await secondLaunch.waitFor({ state: 'hidden' });
    await page.getByText('Upcoming matches', { exact: true }).waitFor();
    console.log('PASS launch timing: starts on a different advert after reload and auto-dismisses after three seconds when app is ready');
    await current.context.close();

    for (const failure of ['fetch', 'images']) {
      current = await openSession(browser, 'fan');
      ({ page, state } = current);
      page.on('pageerror', error => errors.push(error.message));
      if (failure === 'fetch') state.failSettingsRead = true;
      else state.failImages = true;
      await page.goto(base + '/fan');
      await page.getByText('Upcoming matches', { exact: true }).waitFor();
      if (failure === 'images') await page.getByRole('dialog', { name: 'Advertisement' }).waitFor({ state: 'hidden' });
      else assert.equal(await page.getByRole('dialog', { name: 'Advertisement' }).count(), 0);
      await current.context.close();
    }
    console.log('PASS launch fallback: failed settings fetch and broken advert images never block the app');
    assert.deepEqual(errors, []);
    console.log('PASS no uncaught browser errors');
  } catch (error) {
    if (current) {
      console.error((await current.page.locator('body').innerText()).slice(-5000));
      await current.page.screenshot({ path: path.join(output, 'advert-launch-failure.png'), fullPage: true });
    }
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
