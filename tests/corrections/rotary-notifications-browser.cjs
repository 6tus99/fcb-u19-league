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
  const state = { notices: [], messages: [], adverts: options.adverts ?? [first, second], failSave: false, failPost: false, failUpload: false, failSettings: Boolean(options.failSettings), posts: [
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
    let rows = ({ profiles: [profile, { id: friend, full_name: 'League Friend', display_name: 'League Friend', role: 'fan' }], league_settings: options.legacy ? [{ key: 'ad_banner_url', value: first.url }] : settings, posts: state.posts, notifications: state.notices, messages: state.messages,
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
      if (method === 'PATCH') rows.filter(row => [...url.searchParams].every(([key,value]) => value.startsWith('eq.') ? String(row[key]) === value.slice(3) : value.startsWith('in.(') ? value.slice(4,-1).split(',').includes(String(row[key])) : value === 'is.null' ? row[key] == null : true)).forEach(row => Object.assign(row, data));
    }
    rows = rows.filter(row => [...url.searchParams].every(([key, value]) => {
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('in.(')) return value.slice(4,-1).split(',').includes(String(row[key]));
      if (value === 'is.null') return row[key] == null;
      return true;
    }));
    const offset=Number(url.searchParams.get('offset')||0); const limit=Number(url.searchParams.get('limit')||rows.length); const total=rows.length; rows=rows.slice(offset,offset+limit);
    const single = (req.headers().accept || '').includes('vnd.pgrst.object');
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-${Math.max(0,rows.length-1)}/${total}`, 'access-control-expose-headers': 'content-range' }, body: method === 'HEAD' ? '' : JSON.stringify(single ? rows[0] || null : rows) });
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
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  try {
    for (const theme of ['light','dark']) for (const reducedMotion of ['reduce','no-preference']) {
      const s=await session({adverts:[],theme,reducedMotion}); const {page,state}=s;
      state.messages=[{id:'msg-1',recipient_id:uid,sender_id:friend,body:'private message',read_at:null,created_at:new Date().toISOString()}];
      state.notices=[
        {id:'n1',user_id:uid,title:'League announcement',body:'Season information',link:'/news',read_at:null,created_at:new Date().toISOString()},
        {id:'n2',user_id:uid,title:'New message',body:'PRIVATE BODY MUST NOT APPEAR',link:'/messages/'+friend,read_at:null,created_at:new Date().toISOString()},
      ];
      await page.clock.install();
      for (const width of [320,375,390,1024]) {
        await page.setViewportSize({width,height:667}); await page.goto(base+'/fan');
        const bell=page.locator('button[data-new-notifications]');await bell.waitFor();await page.waitForFunction(()=>Boolean(document.querySelector('button[data-new-notifications]') && !document.querySelector('button[data-new-notifications]').disabled));
        const arrow=page.locator('#shortcut-tray-toggle');
        assert.equal(await arrow.locator('[data-crescent-handle]').count(),1);
        await page.waitForFunction(()=>document.querySelector('[data-crescent-count-ball] circle'));
        assert.equal(await arrow.locator('[data-crescent-count-ball] circle').getAttribute('fill'),'#b4ed00');
        await page.waitForFunction(()=>document.querySelector('[data-crescent-count]')?.textContent.trim()==='3');
        const handleSize=await arrow.boundingBox();assert.ok(handleSize.width>=78&&handleSize.height>=90);
        const numberRect=await arrow.locator('[data-crescent-count]').boundingBox();
        assert.ok(numberRect.x>=handleSize.x && numberRect.x+numberRect.width<=handleSize.x+handleSize.width,'count inside handle');
        if(width===375) await shot(page,'green-count-closed-'+theme+'-'+reducedMotion);
        await arrow.click();await sleep(500);
        assert.equal(await page.getByRole('navigation',{name:'Main navigation'}).getAttribute('data-navigation-mode'),'icons');
        const activeNav=page.getByRole('navigation',{name:'Main navigation'}).locator('[aria-current="page"]');
        assert.equal(await activeNav.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(180, 237, 0)','selected nav matches reference lime');
        const shell=await page.locator('[data-rotary-drawer]').boundingBox();assert.ok(shell.x>=0&&shell.x+shell.width<=width&&shell.y>=0&&shell.y+shell.height<=667);
        const region=page.getByRole('region',{name:'Shortcut wheel'});
        assert.equal(await page.locator('[data-shortcut-design]').getAttribute('data-shortcut-design'),'football-pitch');
        assert.equal(await region.locator('[data-pitch-markings]').count(),1);
        assert.deepEqual(await region.locator('[data-shortcut-label]').allTextContents(),['Create post','Messages','Bet']);
        assert.equal(await region.locator('[data-pitch-markings] circle[fill="none"]').count(),2,'outline circles only; no filled centre spot');
        assert.equal(await page.locator('[data-wheel-theme]').getAttribute('data-wheel-theme'),theme);
        if(width===375) {
          const target=theme==='light'?'dark':'light';
          await page.getByRole('button',{name:'Switch to '+target+' theme',exact:true}).click();
          assert.equal(await page.locator('[data-wheel-theme]').getAttribute('data-wheel-theme'),target);
          await page.getByRole('button',{name:'Switch to '+theme+' theme',exact:true}).click();
          assert.equal(await arrow.getAttribute('aria-expanded'),'true','theme toggle preserves open state');
        }
        // Fan page has Messages available without entering Pa-Stand.
        const messages=region.locator('[data-rotary-item="messages"]');await messages.waitFor();assert.equal(await messages.getAttribute('aria-pressed'),'true');
        assert.equal(await region.locator('[data-rotary-item]').count(),3);
        assert.equal(await page.getByRole('button',{name:'Spin shortcut wheel',exact:true}).count(),0);
        const arrowStyle=await arrow.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow,border:s.borderTopWidth};});
        assert.equal(arrowStyle.bg,'rgba(0, 0, 0, 0)');assert.equal(arrowStyle.shadow,'none');assert.equal(arrowStyle.border,'0px');
        assert.equal(await arrow.locator('[data-crescent-handle]').count(),0);
        assert.equal(await arrow.locator('[data-open-drawer-arrow]').count(),1);
        const toggleRect=await arrow.boundingBox(), drawerRect=await region.boundingBox();
        assert.ok(Math.abs(toggleRect.y+toggleRect.height/2-drawerRect.y-drawerRect.height/2)<3,'toggle centred on drawer');
        await arrow.click();assert.equal(await arrow.getAttribute('aria-expanded'),'false');
        await arrow.click();await sleep(500);assert.equal(await arrow.getAttribute('aria-expanded'),'true');
        const boxes=await region.locator('[data-rotary-item]').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.rotaryItem,x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}));
        assert.ok(boxes.every(r=>r.x>=0&&r.right<=width&&r.width>=44&&r.height>=44),'all three fit and remain tappable');

        if(reducedMotion==='reduce') assert.equal(await messages.evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
        await page.getByRole('group',{name:'Choose a shortcut'}).press('ArrowDown');await sleep(500);
        assert.equal(await region.locator('[data-rotary-item="betting"]').getAttribute('aria-pressed'),'true');
        await page.getByRole('group',{name:'Choose a shortcut'}).press('ArrowUp');await sleep(500);
        assert.equal(await messages.getAttribute('aria-pressed'),'true');
        await page.getByRole('group',{name:'Choose a shortcut'}).press('ArrowDown');await sleep(1000);
        assert.equal(await region.locator('[data-rotary-item="betting"]').getAttribute('aria-pressed'),'true');
        assert.equal(new URL(page.url()).pathname,'/fan','Spin must select, not navigate');
        await page.getByRole('group',{name:'Choose a shortcut'}).press('ArrowUp');await sleep(1000);
        await page.clock.runFor(12000);assert.equal(await arrow.getAttribute('aria-expanded'),'true');
        await fit(page);
        if(width===375) await shot(page,'green-count-home-'+theme+'-'+reducedMotion);
        await messages.click();await page.waitForURL('**/messages');await page.waitForFunction(()=>document.querySelector('#shortcut-tray-toggle')?.getAttribute('aria-expanded')==='false');assert.equal(await arrow.getAttribute('aria-expanded'),'false');
        await page.goto(base+'/social');await page.locator('[data-post-card]').first().waitFor();await arrow.click();await sleep(500);
        if(width===375) {
          const cardStyle=await page.locator('[data-post-card]').first().evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,text:s.color};});
          assert.equal(cardStyle.bg,theme==='dark'?'rgb(16, 30, 64)':'rgb(177, 202, 220)');
          assert.equal(cardStyle.text,theme==='dark'?'rgb(242, 245, 255)':'rgb(16, 43, 72)');
          await shot(page,'green-count-social-'+theme+'-'+reducedMotion);
        }
        const create=page.locator('[data-rotary-item="create"]');await create.click();const composer=page.getByRole('dialog',{name:'Create a post',exact:true});await composer.waitFor();assert.equal(await page.locator('#shortcut-tray-toggle').count(),0);await composer.getByRole('button',{name:'Close',exact:true}).click();await composer.waitFor({state:'hidden'});
        await arrow.press('Escape');assert.equal(await arrow.getAttribute('aria-expanded'),'false');
      }
      await page.setViewportSize({width:375,height:667}); await page.goto(base+'/fan'); await page.waitForFunction(()=>Boolean(document.querySelector('button[data-new-notifications]') && !document.querySelector('button[data-new-notifications]').disabled));
      const bell=page.locator('button[data-new-notifications]');
      assert.equal(await bell.getAttribute('data-new-notifications'),'2');
      const before=state.writes.filter(w=>w.table==='notifications').length;
      await bell.click();await page.getByRole('menu').waitFor();
      assert.equal(await bell.getAttribute('data-new-notifications'),'0');
      assert.equal(state.writes.filter(w=>w.table==='notifications').length,before,'opening bell must not mark notices read');
      assert.equal(await page.locator('[data-notification-unread="true"]').count(),2);
      assert.equal(await page.getByText('PRIVATE BODY MUST NOT APPEAR',{exact:true}).count(),0);
      await shot(page,'notifications-highlight-'+theme+'-'+reducedMotion);
      await page.keyboard.press('Escape');await page.reload();await page.waitForFunction(()=>Boolean(document.querySelector('button[data-new-notifications]') && !document.querySelector('button[data-new-notifications]').disabled));assert.equal(await bell.getAttribute('data-new-notifications'),'0','reset survives reload on this browser');
      state.notices.unshift({id:'n3',user_id:uid,title:'Recent arrival',body:'New information',link:'/news',read_at:null,created_at:new Date().toISOString()});
      await page.clock.runFor(31000);await page.waitForFunction(()=>document.querySelector('[aria-label="Notifications"]').dataset.newNotifications==='1');
      await bell.click();assert.equal(await bell.getAttribute('data-new-notifications'),'0');
      await page.getByRole('menuitem').filter({has:page.locator('[data-notification-id="n3"]')}).click();await page.waitForURL('**/news');assert.ok(state.notices.find(n=>n.id==='n3').read_at);assert.equal(state.notices.find(n=>n.id==='n1').read_at,null);
      await page.goto(base+'/messages/'+friend);await page.getByPlaceholder('Type a message…').waitFor();assert.equal(await page.locator('#shortcut-tray-toggle').count(),0);
      for (const pathname of ['/standings','/teams','/matches','/news','/fan/betting','/messages']) {
        await page.setViewportSize({width:320,height:740});await page.goto(base+pathname);
        await page.getByRole('navigation',{name:'Main navigation'}).waitFor();await sleep(300);await fit(page);
        assert.equal(new URL(page.url()).pathname,pathname);
      }
      await s.close();console.log('PASS '+theme+' / '+reducedMotion+': three visible shortcuts fit, rotation/keyboard, Messages direct, composer, no timers, bell acknowledgement and separate highlights/new arrivals');
    }
    {
      const s=await session({adverts:[]}); const {page,state}=s;
      state.notices=Array.from({length:205},(_,index)=>({id:'paged-'+index,user_id:uid,title:'Paged notice '+index,link:'/news',read_at:null,created_at:new Date().toISOString()}));
      await page.goto(base+'/fan');await page.waitForFunction(()=>document.querySelector('button[data-new-notifications]')?.dataset.newNotifications==='205');
      await page.locator('button[data-new-notifications]').click();assert.equal(await page.locator('button[data-new-notifications]').getAttribute('data-new-notifications'),'0');
      assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('fcb-bell-ack-00000000-0000-0000-0000-000000000001'))).length,205);
      assert.equal(state.notices.filter(n=>n.read_at).length,0);await s.close();
      console.log('PASS badge acknowledgement includes all 205 unread IDs across pages without marking them read');
    }
    {
      const s=await session({adverts:[]}); const {page,state}=s;
      const matchId='01b20000-0000-4000-8000-000000000020';
      state.notices=[1,2].map(i=>({id:'match-'+i,user_id:uid,title:'Match event '+i,link:'/matches/'+matchId,read_at:null,created_at:new Date().toISOString()}));
      await page.goto(base+'/fan');await page.waitForFunction(()=>document.querySelector('button[data-new-notifications]')?.dataset.newNotifications==='2');
      await page.locator('button[data-new-notifications]').click();await page.getByRole('button',{name:'Match updates, 2 updates',exact:true}).click();
      assert.equal(state.writes.filter(w=>w.table==='notifications').length,0,'merely expanding a group is not read-all');
      assert.equal(await page.locator('[data-notification-unread="true"]').count(),2);await s.close();
      console.log('PASS expanding a match group retains unopened event highlights');
    }
    console.log('ALL ROTARY / NOTIFICATION CHECKS PASSED');
  } catch(error) { if(debugPage&&!debugPage.isClosed()){ console.error(await debugPage.locator('body').innerText());await debugPage.screenshot({path:out+'/rotary-failure.png'}); } throw error; }
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
