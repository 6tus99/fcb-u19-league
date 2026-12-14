import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TeamProfileHeader from './TeamProfileHeader';
jest.mock('../utils/teamBranding',()=>({teamImageUrl:path=>path?'/fixture/'+path:undefined}));
let host,root;
const team={id:'home',name:'Home United',short_name:'HOM',primary_color:'#17276a',city:'Blantyre',stadium:'Community Ground',cover_path:'cover.webp',profile_bio:'Our real club bio'};
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);});
afterEach(()=>{act(()=>root.unmount());host.remove();delete global.IS_REACT_ACT_ENVIRONMENT;});
test('manager uses profile cover, logo, club info and existing actual statistics',()=>{
 act(()=>root.render(<TeamProfileHeader team={team} row={{P:3,W:1,D:2,L:0,Pts:5}} rank={4} headingComponent="h2" showBio actions={<button>Edit team profile</button>}/>));
 expect(host.querySelector('h2').textContent).toBe('Home United');expect(host.querySelector('[data-team-cover] img').getAttribute('src')).toBe('/fixture/cover.webp');
 for(const text of ['#4 in league','5 points','3 played','Community Ground','Our real club bio','Edit team profile'])expect(host.textContent).toContain(text);
});
test('header is read-only without provided controls; tabs can be shared by public profile',()=>{
 act(()=>root.render(<TeamProfileHeader team={team}><div>Profile tabs</div></TeamProfileHeader>));
 expect(host.querySelector('button')).toBeNull();expect(host.textContent).toContain('Profile tabs');expect(host.textContent).not.toContain('Our real club bio');
});
test('missing and broken covers fall back without a broken image and recover when artwork changes',()=>{
 act(()=>root.render(<TeamProfileHeader team={team}/>));act(()=>host.querySelector('[data-team-cover] img').dispatchEvent(new Event('error')));expect(host.querySelector('[data-team-cover] img')).toBeNull();
 act(()=>root.render(<TeamProfileHeader team={{...team,cover_path:'new-cover.webp'}}/>));expect(host.querySelector('[data-team-cover] img').getAttribute('src')).toBe('/fixture/new-cover.webp');
 act(()=>root.render(<TeamProfileHeader team={{...team,cover_path:null}}/>));expect(host.querySelector('[data-team-cover] img')).toBeNull();
});
