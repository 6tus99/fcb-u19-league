const { chromium } = require('playwright');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const api = 'https://placeholder.supabase.co';
const base = process.env.TEST_BASE_URL || 'http://localhost:8765';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error('This fixture is local-only. Refusing a non-local test URL.');
const uid = '00000000-0000-0000-0000-000000000001';
const friend = '00000000-0000-0000-0000-000000000002';
const posterPath = process.env.TEST_POSTER_PATH;
const out = path.join(__dirname, 'artifacts', 'complete-update');
fs.mkdirSync(out, { recursive: true });
const first = { id: 'salon', title: 'Salon sponsor', alt: 'Salon hairstyle advertisement', url: api+'/storage/v1/object/public/app-assets/poster-a.jpeg', link: 'https://example.com/salon', enabled: true, order: 0 };
const second = { ...first, id: 'second', title: 'Second sponsor', url: api+'/storage/v1/object/public/app-assets/poster-b.jpeg', order: 1 };
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#17276a"/><text x="50" y="400" fill="#8fc244" font-size="46">TEST SPONSOR</text></svg>');
const poster = posterPath ? fs.readFileSync(posterPath) : svg;
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
let browser;
let debugPage;

async function session(options = {}) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: 'light', serviceWorkers: 'block', reducedMotion: options.reducedMotion || 'reduce' });
  const state = { adverts: options.adverts ?? [first, second], failSave: false, failPost: false, failUpload: false, failSettings: Boolean(options.failSettings), posts: [
    { id: 'post-1', user_id: friend, body: 'Populated liked post with two-digit counts', created_at: new Date().toISOString(), profiles: { full_name: 'League Friend', role: 'fan' } },
    { id: 'post-2', user_id: friend, body: 'Populated post without counts', created_at: new Date().toISOString(), profiles: { full_name: 'League Friend', role: 'fan' } },
  ], writes: [], errors: [] };
  await context.addInitScript(({ uid, theme }) => {
    localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({ access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.test', refresh_token: 'fake', token_type: 'bearer', expires_at: Math.floor(Date.now()/1000)+86400, expires_in: 86400, user: { id: uid, email: 'test@example.com', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} } }));
    if (!localStorage.getItem('fcb-theme')) localStorage.setItem('fcb-theme', theme);
    localStorage.setItem('fcb-install-dismissed', '1');
  }, { uid, theme: options.theme || 'light' });
  await context.route('**/*', route => { const u = new URL(route.request().url()); return u.origin === new URL(base).origin || u.origin === api ? route.fallback() : route.abort(); });
  await context.routeWebSocket(/\/realtime\/v1\/websocket/, socket => socket.onMessage(() => {}));
  // All backend requests are intercepted, including storage writes.
  await context.route(api+'/**', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.includes('/storage/v1/object/')) {
      if (req.method() === 'POST') {
        state.writes.push({ table: 'storage', method: 'POST' });
        return route.fulfill({ status: state.failUpload ? 400 : 200, json: state.failUpload ? { message: 'Mock upload failure', error: 'Mock upload failure' } : { Key: 'mock-upload', Id: 'upload-id' } });
      }
      if (url.pathname.includes('/broken')) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: posterPath ? 'image/jpeg' : 'image/svg+xml', body: poster });
    }
    const table = url.pathname.split('/rest/v1/')[1];
    const method = req.method();
    if (table === 'league_settings' && options.settingsDelay) await sleep(options.settingsDelay);
    if (table === 'teams' && options.pageDelay) await sleep(options.pageDelay);
    if (table === 'league_settings' && state.failSettings) return route.fulfill({ status: 500, json: { message: 'Mock settings failure', code: 'TEST' } });
    if (table?.startsWith('rpc/')) return route.fulfill({ json: table.includes('points') ? 500 : [] });
    const profile = { id: uid, full_name: 'Test Fan', display_name: 'Test Fan', email: 'test@example.com', role: options.role || 'fan', points: 500, dashboard_pin_hash: crypto.createHash('sha256').update(uid+':123456').digest('hex') };
    const settings = [{ key: 'league_name', value: 'FCB Under 19 Football League' }, { key: 'adverts', value: JSON.stringify(state.adverts) }];
    let rows = ({ profiles: [profile, { id: friend, full_name: 'League Friend', display_name: 'League Friend', role: 'fan' }], league_settings: options.legacy ? [{ key: 'ad_banner_url', value: first.url }] : settings, posts: state.posts,
      post_likes: Array.from({ length: 12 }, (_, i) => ({ post_id: 'post-1', user_id: i ? 'liker-'+i : uid })),
      post_comments: Array.from({ length: 11 }, (_, i) => ({ id: 'comment-'+i, post_id: 'post-1', user_id: friend, body: 'Comment '+i, created_at: new Date().toISOString(), profiles: { full_name: 'League Friend' } })),
      post_reactions: Array.from({ length: 10 }, (_, i) => ({ id: 'rx-'+i, post_id: 'post-1', user_id: friend, kind: 'photo', media_url: first.url, created_at: new Date().toISOString() })),
    })[table] || [];
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      state.writes.push({ table, method });
      const data = req.postDataJSON();
      if (table === 'league_settings') {
        if (state.failSave) return route.fulfill({ status: 400, json: { message: 'Mock save failure', code: 'TEST' } });
        const advertsSetting = (Array.isArray(data) ? data : [data]).find(row => row.key === 'adverts');
        if (advertsSetting) state.adverts = JSON.parse(advertsSetting.value);
      }
      if (table === 'posts' && method === 'POST') {
        if (state.failPost) return route.fulfill({ status: 400, json: { message: 'Mock posting failure', code: 'TEST' } });
        state.posts.unshift({ ...data, id: 'new-post', created_at: new Date().toISOString(), profiles: { full_name: profile.full_name, role: profile.role } });
      }
      if (table === 'post_likes' && method === 'DELETE') state.unliked = true;
      if (table === 'post_likes' && method === 'POST') state.liked = true;
      if (method === 'PATCH') rows.forEach(row => Object.assign(row, data));
    }
    rows = rows.filter(row => [...url.searchParams].every(([key, value]) => {
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('in.(')) return value.slice(4,-1).split(',').includes(String(row[key]));
      if (value === 'is.null') return row[key] == null;
      return true;
    }));
    const single = (req.headers().accept || '').includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-${Math.max(0,rows.length-1)}/${rows.length}`, 'access-control-expose-headers': 'content-range' }, body: method === 'HEAD' ? '' : JSON.stringify(single ? rows[0] || null : rows) });
  });
  const page = await context.newPage();
  debugPage = page;
  page.on('pageerror', error => state.errors.push(error.message));
  const skip = async () => {
    const dialog = page.getByRole('dialog', { name: 'Advertisement', exact: true });
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Skip advertisement' }).click();
  };
  const close = async () => { assert.deepEqual(state.errors, [], 'browser runtime errors'); await context.close(); };
  return { context, page, state, skip, close };
}
const fit = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'page must fit viewport');
const shot = async (page, name) => { await page.waitForTimeout(300); return page.screenshot({ path: path.join(out, name+'.png'), fullPage: false }); };

(async () => {
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    // Actual poster loads, remains readable, auto-dismisses, rotates across reloads.
    {
      const s = await session(); const {page} = s;
      await page.goto(base+'/fan');
      const ad = page.getByRole('dialog', { name: 'Advertisement', exact: true });
      await ad.waitFor(); await ad.locator('img').evaluate(img => img.complete && img.naturalWidth > 0 || new Promise(resolve => img.onload = resolve));
      assert.match(await ad.locator('img').getAttribute('src'), /poster-a/);
      await fit(page); await shot(page, 'launch-advert-375');
      await page.waitForTimeout(1800); assert.equal(await ad.isVisible(), true);
      await ad.waitFor({ state: 'hidden', timeout: 3000 });
      await page.reload(); await ad.waitFor(); assert.match(await ad.locator('img').getAttribute('src'), /poster-b/);
      await s.skip();
      await page.getByRole('link', { name: 'News', exact: true }).click();
      assert.equal(await ad.isVisible(), false, 'SPA navigation must not reopen launch ad');
      await s.close(); console.log('PASS launch poster, initial duration, auto-dismiss, Skip, rotation and route persistence');
    }
    {
      const s = await session({pageDelay: 6500, reducedMotion: 'no-preference'}); const {page} = s;
      await page.goto(base+'/fan'); const ad = page.getByRole('dialog', { name: 'Advertisement', exact: true }); await ad.waitFor();
      await page.waitForTimeout(3400); assert.equal(await ad.isVisible(), true, 'page data still loading');
      assert.match(await ad.locator('img').getAttribute('src'), /poster-b/);
      await ad.waitFor({state:'hidden',timeout:5000}); await s.close(); console.log('PASS slideshow waits for real page loading, then dismisses');
    }
    for (const options of [{adverts:[]}, {adverts:[{...first,enabled:false}]}, {adverts:[{...first,url:api+'/storage/v1/object/public/app-assets/broken.jpg'}]}, {failSettings:true}]) {
      const s = await session(options); await s.page.goto(base+'/fan'); await s.page.getByText('Upcoming matches',{exact:true}).waitFor();
      await s.page.waitForTimeout(350); assert.equal(await s.page.getByRole('dialog',{name:'Advertisement',exact:true}).isVisible(),false); await s.close();
    }
    {const s=await session({legacy:true});await s.page.goto(base+'/fan');await s.page.getByRole('dialog',{name:'Advertisement',exact:true}).waitFor();await s.skip();await s.close();}
    console.log('PASS empty, disabled, broken, failed settings and legacy advert fallbacks');

    // Admin authorization and PIN remain intact; CRUD is mocked, never production.
    {
      const s = await session({role:'fan',adverts:[]}); await s.page.goto(base+'/admin/settings');
      await s.page.waitForURL('**/fan'); assert.equal(await s.page.getByRole('button',{name:'Upload and add advert'}).count(),0);await s.close();
    }
    {
      const s = await session({role:'admin',adverts:[]}); const {page,state}=s;await page.goto(base+'/admin/settings');
      await page.getByLabel(/^6-digit password/).fill('123456');await page.getByRole('button',{name:'Unlock',exact:true}).click();
      await page.getByText('Add an advert',{exact:true}).waitFor();
      assert.equal(await page.getByText('No adverts added yet.',{exact:true}).isVisible(),true);
      await page.getByLabel('New advert title',{exact:true}).fill('Salon sponsor');
      await page.getByLabel('New advert accessible image description',{exact:true}).fill('Salon hairstyle advertisement');
      await page.getByLabel('Upload advert image',{exact:true}).setInputFiles({ name:'salon.jpeg',mimeType:'image/jpeg',buffer:poster });
      state.failUpload=true;await page.getByRole('button',{name:'Upload and add advert',exact:true}).click();await page.getByText(/Could not upload advert image/).waitFor();
      state.failUpload=false;await page.getByRole('button',{name:'Upload and add advert',exact:true}).click();await page.getByText('Image uploaded. Save advert changes to publish it.',{exact:true}).waitFor();
      state.failSave=true;await page.getByRole('button',{name:'Save advert changes',exact:true}).click();await page.getByText(/Could not save adverts/).waitFor();
      assert.equal(await page.getByLabel(/^Advert title/).inputValue(),'Salon sponsor');
      state.failSave=false;await page.getByRole('button',{name:'Save advert changes',exact:true}).click();await page.getByText('Advert changes saved.',{exact:true}).waitFor();assert.equal(state.adverts.length,1);
      for (const name of ['Second poster','Third poster']) {
        await page.getByLabel('New advert title',{exact:true}).fill(name);await page.getByLabel('New advert accessible image description',{exact:true}).fill(name);
        await page.getByLabel('Upload advert image',{exact:true}).setInputFiles({name:'poster.jpeg',mimeType:'image/jpeg',buffer:poster});await page.getByRole('button',{name:'Upload and add advert',exact:true}).click();await page.getByText('Image uploaded. Save advert changes to publish it.',{exact:true}).waitFor();
      }
      await page.getByRole('button',{name:'Move Third poster up',exact:true}).click();
      await page.getByRole('button',{name:'Remove Second poster',exact:true}).click();
      await page.getByRole('switch',{name:'Enabled',exact:true}).last().uncheck();
      await page.getByRole('button',{name:'Save advert changes',exact:true}).click();await page.getByText('Advert changes saved.',{exact:true}).waitFor();
      assert.deepEqual(state.adverts.map(a=>a.title),['Salon sponsor','Third poster']);assert.equal(state.adverts[1].enabled,false);
      for (const theme of ['light','dark']) {
        const toggle = page.getByRole('button',{name:'Switch to '+theme+' theme',exact:true});
        if (await toggle.isVisible()) await toggle.click();
        for (const width of [320,375,390]) {
          await page.setViewportSize({width,height:812}); await fit(page);
        }
        await page.getByText('Advertisements',{exact:true}).scrollIntoViewIfNeeded();
        await shot(page,'admin-advert-manager-'+theme);
      }
      await shot(page,'admin-advert-manager-390');await s.close();console.log('PASS admin role and PIN gate, upload failure/retry, save failure/retry, add/reorder/remove/disable');
    }
    {
      const s=await session({role:'admin',adverts:[]});const {page,state}=s;await page.goto(base+'/admin/settings');await page.getByLabel(/^6-digit password/).fill('123456');
      state.failSettings=true;await page.getByRole('button',{name:'Unlock',exact:true}).click();await page.getByText('Settings unavailable',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Save advert changes',exact:true}).count(),0);await s.close();
      console.log('PASS failed settings load cannot overwrite saved settings');
    }

    for (const theme of ['light','dark']) for (const width of [320,375,390]) {
      const s=await session({adverts:[],theme});const {page,state}=s;await page.setViewportSize({width,height:812});await page.goto(base+'/social');
      await page.locator('[data-post-card]').first().waitFor();await page.getByRole('button',{name:'Like, 12',exact:true}).waitFor();
      await fit(page);
      const actions=await page.locator('[data-post-actions]').first().evaluate(el=>{const card=el.closest('[data-post-card]').getBoundingClientRect();return [...el.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,inside:r.x>=card.x&&r.right<=card.right};});});
      assert.equal(actions.length,4);assert.ok(actions.every(a=>a.inside&&a.h>=44));assert.equal(actions[0].y,actions[1].y);assert.ok(actions[2].y>actions[0].y);assert.ok(actions[0].x+actions[0].w<=actions[1].x);
      await page.getByRole('button',{name:'Like, 12',exact:true}).click();assert.equal(state.unliked,true);
      await page.getByRole('button',{name:'React, 10',exact:true}).click();await page.getByRole('menuitem',{name:/Sticker/}).waitFor();await page.keyboard.press('Escape');
      await page.getByRole('button',{name:'Comment (11)',exact:false}).count().then(async count=>{ if(count) await page.getByRole('button',{name:'Comment (11)',exact:false}).click(); else await page.getByRole('button',{name:/Comment.*11/}).click(); });
      await page.getByRole('button',{name:'Gift',exact:true}).first().click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();
      await page.getByRole('button',{name:/Comment.*11/}).click();
      await page.waitForTimeout(3400);
      const arrow=page.locator('#shortcut-tray-toggle');assert.equal(await arrow.getAttribute('aria-expanded'),'false');
      await arrow.click();assert.equal(await arrow.getAttribute('aria-expanded'),'true');await page.waitForTimeout(3300);assert.equal(await arrow.getAttribute('aria-expanded'),'true');
      const plus=page.getByRole('button',{name:'Create post',exact:true}); const messages=page.getByRole('link',{name:'Open Messages',exact:true});const betting=page.getByRole('link',{name:'Betting board',exact:true});
      const [p,m,b]=await Promise.all([plus.boundingBox(),messages.boundingBox(),betting.boundingBox()]);assert.ok(p.y+p.height<m.y&&m.y+m.height<b.y);assert.equal(p.width,48);
      await shot(page,`tray-open-${width}-${theme}`);await arrow.click();assert.equal(await arrow.getAttribute('aria-expanded'),'false');await shot(page,`tray-closed-${width}-${theme}`);
      assert.equal(await page.locator('[data-create-post-shortcut]').getAttribute('tabindex'),'-1');
      await arrow.click();await plus.click();const composer=page.getByRole('dialog',{name:'Create a post',exact:true});await composer.waitFor();assert.equal(await arrow.count(),0);
      const input=composer.getByPlaceholder("What's happening in the league?");await input.fill('Draft survives closing');await composer.getByRole('button',{name:'Close',exact:true}).click();
      await composer.waitFor({state:'hidden'}); if (await page.locator('#shortcut-tray-toggle').getAttribute('aria-expanded') !== 'true') await page.locator('#shortcut-tray-toggle').click();await page.getByRole('button',{name:'Create post',exact:true}).click();assert.equal(await input.inputValue(),'Draft survives closing');
      await shot(page,`composer-${width}-${theme}`);await fit(page);
      state.failPost=true;await composer.getByRole('button',{name:'Post',exact:true}).click();await page.getByText('Mock posting failure',{exact:true}).waitFor();assert.equal(await input.inputValue(),'Draft survives closing');
      state.failPost=false;await composer.getByRole('button',{name:'Post',exact:true}).click();await composer.waitFor({state:'hidden'});await page.getByText('Draft survives closing',{exact:true}).waitFor();
      assert.deepEqual(state.errors,[]);await s.close();
    }
    console.log('PASS populated action layout and handlers, automatic/manual tray, plus stacking, draft retention, failed/successful posting at 320/375/390 in both themes');
    console.log('ALL COMBINED BROWSER CHECKS PASSED');
  } catch(error) {
    if(debugPage && !debugPage.isClosed()) { console.error('BODY:',await debugPage.locator('body').innerText()); console.error('DIALOGS', await debugPage.locator('[role=dialog]').evaluateAll(es=>es.map(e=>({html:e.outerHTML.slice(0,2500),hidden:e.getAttribute('aria-hidden')})))); console.error('ARIA',await debugPage.locator('body').ariaSnapshot()); await debugPage.screenshot({path:path.join(out,'failure.png')}); }
    throw error;
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
