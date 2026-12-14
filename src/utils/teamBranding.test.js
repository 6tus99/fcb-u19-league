import { canEditTeamProfile, teamImageUrl, validateTeamImage } from './teamBranding';
jest.mock('../lib/supabase',()=>({__esModule:true,default:{storage:{from:()=>({getPublicUrl:path=>({data:{publicUrl:'https://example.invalid/team-branding/'+path}})})}}}));
const id='00000000-0000-4000-8000-000000000010';
test('only own manager and admin may edit club branding',()=>{
 expect(canEditTeamProfile({id:'a',role:'admin'},id)).toBe(true);
 expect(canEditTeamProfile({id:'m',role:'manager',team_id:id},id)).toBe(true);
 for(const p of [null,{}, {id:'m',role:'manager',team_id:'other'},{id:'m',role:'manager',team_id:null},{id:'f',role:'fan',team_id:id},{id:'p',role:'player',team_id:id},{id:'o',role:'official'}])expect(canEditTeamProfile(p,id)).toBe(false);
});
test('team images use only the isolated branding bucket and known object paths',()=>{
 expect(teamImageUrl(`${id}/${id}/logo-${id}.webp`)).toMatch(/team-branding/);
 for(const path of [null,'','https://untrusted.example/a.png',`${id}/../../logo.png`,`${id}/${id}/logo-${id}.svg`,`${id}/${id}/other-${id}.webp`])expect(teamImageUrl(path)).toBeUndefined();
});
test('raster input formats, nonempty files and source10MB cap enforced',()=>{
 for(const type of ['image/png','image/jpeg','image/webp'])expect(()=>validateTeamImage({type,size:1024})).not.toThrow();
 for(const file of [null,{type:'image/svg+xml',size:200},{type:'image/gif',size:200},{type:'image/png',size:0},{type:'image/png',size:11*1024*1024}])expect(()=>validateTeamImage(file)).toThrow();
});
