import { mergeSquad, playerEventIdentity, requestPlayerName } from './squad';
test('same-named accounts and squad players remain distinct identities',()=>{
 const result=mergeSquad([{id:'account',full_name:'Alex Banda'}],[{id:'squad',full_name:'Alex Banda',team_id:'home',profile_id:null}]);
 expect(result).toHaveLength(2);expect(result.map(p=>p.id)).toEqual(['account','squad']);
});
test('an approved link replaces a duplicate account row, never a matching name',()=>{
 const result=mergeSquad([{id:'a',full_name:'Account name'},{id:'b',full_name:'Alex Banda'}],[{id:'s',profile_id:'a',full_name:'Alex Banda'}]);
 expect(result.map(p=>p.id).sort()).toEqual(['b','s']);expect(result.find(p=>p.id==='s').account_linked).toBe(true);
});
test('squad event identity never puts a squad ID into the profiles foreign key',()=>{
 expect(playerEventIdentity({id:'s',squad_player_id:'s',profile_id:'a'})).toEqual({p_player_id:null,p_squad_player_id:'s'});
 expect(playerEventIdentity({id:'a'})).toEqual({p_player_id:'a'});
 expect(playerEventIdentity(null)).toEqual({p_player_id:null});
});
test('request names work before account registration and show squad identity on links',()=>{
 expect(requestPlayerName({player_name:'Name only'})).toBe('Name only');
 expect(requestPlayerName({squad_player:{full_name:'Squad name'},player:{full_name:'Account name'}})).toBe('Squad name');
 expect(requestPlayerName({player:{full_name:'Account name'}})).toBe('Account name');
});
test('empty roster and missing names do not fabricate identities',()=>{
 expect(mergeSquad()).toEqual([]);expect(requestPlayerName({})).toBe('Unknown player');
});
