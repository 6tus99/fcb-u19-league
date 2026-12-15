import { FAN_NAVIGATION, ROLE_NAVIGATION, dashboardSeenKey, loadDashboardSeen, saveDashboardSeen, unseenDashboardCount, dashboardWorkflowTarget } from './dashboardGuidance';
test('role dashboards have work links only; public pages stay exclusively on fan navigation',()=>{
 const forbidden=['/fan','/social','/news','/standings','/messages','/fan/betting'];
 for(const items of Object.values(ROLE_NAVIGATION))for(const item of items)expect(forbidden).not.toContain(item.to);
 expect(FAN_NAVIGATION.map(i=>i.to)).toEqual(['/fan','/social','/standings','/news']);
 expect(ROLE_NAVIGATION.manager.map(i=>i.to)).toEqual(['/manager','/manager/matches']);
 expect(ROLE_NAVIGATION.commissioner.map(i=>i.to)).toEqual(['/commissioner/match-center']);
 expect(ROLE_NAVIGATION.admin.some(i=>i.to==='/admin/news')).toBe(true);
 expect(ROLE_NAVIGATION.editor[0].to).toBe('/editor/news');
});
test('seen IDs isolate accounts and roles; malformed or blocked storage stays safe',()=>{
 expect(dashboardSeenKey('a','admin')).not.toBe(dashboardSeenKey('b','admin'));
 expect(dashboardSeenKey('a','admin')).not.toBe(dashboardSeenKey('a','manager'));
 const store={value:'["one",4,null]',getItem(){return this.value},setItem(k,v){this.value=v}};
 expect([...loadDashboardSeen(store,'k')]).toEqual(['one']);saveDashboardSeen(store,'k',new Set(['two']));expect([...loadDashboardSeen(store,'k')]).toEqual(['two']);
 store.value='bad';expect(loadDashboardSeen(store,'k').size).toBe(0);
 expect(()=>saveDashboardSeen({setItem(){throw Error()}},'k',new Set())).not.toThrow();
});
test('visiting acknowledges only snapshot IDs; new arrivals still count and read_at is never changed',()=>{
 const a={id:'a',title:'New player addition request',link:'/admin/requests',read_at:null},b={...a,id:'b'};
 const seen=new Set([a.id]);expect(unseenDashboardCount([a],seen)).toBe(0);expect(unseenDashboardCount([a,b],seen)).toBe(1);expect(a.read_at).toBeNull();
 expect(unseenDashboardCount([{id:'general',link:'/news'}, {...b,read_at:'already-read'}],new Set())).toBe(0);
});
test.each([
 [{title:'New player addition request',link:'/admin/requests'},'admin','requests'],
 [{title:'Player addition approved',link:'/'},'manager','squad'],
 [{title:'Transfer approved',link:'/'},'player','team'],
 [{title:'Official report submitted',link:'/commissioner/match-center/reports'},'commissioner','reports'],
 [{title:'New match assignment',link:'/matches/x'},'commissioner','matches'],
 [{title:'New match assignment',link:'/matches/x'},'official','assignments'],
 [{title:'Story review',link:'/editor/news'},'editor','newsdesk'],
 [{title:'Other role update',link:'/admin'},'admin','workflow'],
])('workflow %p guides %s to %s', (notice,role,target)=>expect(dashboardWorkflowTarget(notice,role)).toBe(target));
