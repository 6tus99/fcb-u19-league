import { notificationChannel, dashboardNoticeTarget } from './notificationRouting';
test('corner activity categories include messages and betting, not general match updates',()=>{
 expect(notificationChannel({title:'New message from Alex',link:'/messages/a'})).toBe('messages');
 expect(notificationChannel({title:'Bet won: +50 points',link:'/fan/betting'})).toBe('betting');
 expect(notificationChannel({title:'Bet lost',link:'/'})).toBe('betting');
 expect(notificationChannel({title:'GOAL! Home v Away',link:'/matches/match'})).toBe('general');
 expect(notificationChannel({title:'New comment',link:'/social'})).toBe('general');
});
test.each(['New player addition request','Player addition approved','Player addition declined','You have been added to a team','Player account link approved','Player account link request','New transfer request','Transfer approved','Transfer declined','Official report submitted'])('legacy slash destination %s stays in dashboard',title=>{
 expect(notificationChannel({title,link:'/'})).toBe('dashboard');
});
test('assignment/report/admin links route to dashboard and path boundaries do not swallow players public pages',()=>{
 for(const link of ['/admin/requests','/manager','/official','/commissioner/match-center/reports','/player'])expect(notificationChannel({link})).toBe('dashboard');
 expect(notificationChannel({link:'/players'})).toBe('general');
});
test('query strings and slash destination links resolve to the right channel/role destination',()=>{
 expect(notificationChannel({link:'/fan/betting?tab=results'})).toBe('betting');
 expect(dashboardNoticeTarget({link:'/'},'/manager')).toBe('/manager');
 expect(dashboardNoticeTarget({link:'/admin/requests'},'/admin')).toBe('/admin/requests');
});
