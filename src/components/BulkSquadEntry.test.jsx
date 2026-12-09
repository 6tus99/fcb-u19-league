import { webcrypto } from 'crypto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import BulkSquadEntry from './BulkSquadEntry';
import supabase from '../lib/supabase';
jest.mock('../lib/supabase',()=>({__esModule:true,default:{rpc:jest.fn()}}));
let host,root,done;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);done=jest.fn();supabase.rpc.mockReset();act(()=>root.render(<BulkSquadEntry onSubmitted={done}/>));});
afterEach(()=>{act(()=>root.unmount());host.remove();delete global.IS_REACT_ACT_ENVIRONMENT;});
const button=name=>[...host.querySelectorAll('button')].find(b=>b.textContent===name);
async function click(b){await act(async()=>{b.click();});}
async function setValue(el,value){await act(async()=>{Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));});}
async function paste(){await setValue(host.querySelector('textarea'),'Alex Banda | Defender | Centre-back\nJohn Phiri | Forward');await click(button('Load pasted list for review'));}
test('pasting many players creates editable rows without saving any requests',async()=>{
 await paste();expect(host.querySelectorAll('[data-bulk-player-row]')).toHaveLength(2);expect(supabase.rpc).not.toHaveBeenCalled();
});
test('missing main position is caught before any save',async()=>{
 await click(button('Submit 1 player for approval'));expect(host.textContent).toContain('enter a name');expect(supabase.rpc).not.toHaveBeenCalled();
});
test('successful batch sends all positions in one request and clears only after confirmed response',async()=>{
 await paste();supabase.rpc.mockResolvedValue({data:['r1','r2'],error:null});await click(button('Submit 2 players for approval'));
 expect(supabase.rpc.mock.calls[0][0]).toBe('submit_squad_batch');const payload=supabase.rpc.mock.calls[0][1];expect(payload.p_players).toHaveLength(2);expect(payload.p_players[0].detailed_position).toBe('Centre-back');expect(payload.p_players[1].detailed_position).toBeNull();expect(host.textContent).toContain('2 player requests saved');expect(done).toHaveBeenCalledTimes(1);
});
test('a failed response retains rows and reuses the batch ID on unchanged retry',async()=>{
 await paste();supabase.rpc.mockResolvedValueOnce({data:null,error:{message:'Connection lost'}}).mockResolvedValueOnce({data:['r1','r2'],error:null});
 await click(button('Submit 2 players for approval'));expect(host.querySelectorAll('[data-bulk-player-row]')).toHaveLength(2);expect(host.textContent).toContain('Connection lost');
 await click(button('Submit 2 players for approval'));expect(supabase.rpc.mock.calls[0][1].p_batch_id).toBe(supabase.rpc.mock.calls[1][1].p_batch_id);
});
test('double clicks while saving are latched to one batch RPC',async()=>{
 await paste();let release;supabase.rpc.mockImplementation(()=>new Promise(resolve=>release=resolve));const b=button('Submit 2 players for approval');await act(async()=>{b.click();b.click();});expect(supabase.rpc).toHaveBeenCalledTimes(1);await act(async()=>release({data:['r1','r2'],error:null}));
});

beforeAll(() => { Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto }); });
