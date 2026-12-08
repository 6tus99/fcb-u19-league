import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useMatchUpdates from './useMatchUpdates';
import supabase from '../lib/supabase';
jest.mock('../lib/supabase',()=>({__esModule:true,default:{channel:jest.fn(),removeChannel:jest.fn()}}));
let host,root,listeners,connection,channel;
const Screen=({refresh,id})=><span>{useMatchUpdates(refresh,id)?'delayed':'connected'}</span>;
const flush=async()=>{await act(async()=>{await Promise.resolve();await Promise.resolve();});};
beforeEach(()=>{
 global.IS_REACT_ACT_ENVIRONMENT=true;listeners=[];connection=null;
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
 channel={on:jest.fn((type,settings,callback)=>{listeners.push({settings,callback});return channel;}),subscribe:jest.fn(callback=>{connection=callback;return channel;})};
 supabase.channel.mockReturnValue(channel);supabase.channel.mockClear();supabase.removeChannel.mockClear();
 host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
});
afterEach(()=>{act(()=>root.unmount());host.remove();delete global.IS_REACT_ACT_ENVIRONMENT;});
test('all match and event inserts, updates and deletes are subscribed, with reconnect catch-up',async()=>{
 const refresh=jest.fn().mockResolvedValue();act(()=>root.render(<Screen refresh={refresh}/>));
 expect(listeners.map(x=>x.settings.table)).toEqual(['matches','match_events']);expect(listeners.every(x=>x.settings.event==='*')).toBe(true);
 await act(async()=>connection('SUBSCRIBED'));expect(refresh).toHaveBeenCalledTimes(1);
 await act(async()=>listeners[1].callback());expect(refresh).toHaveBeenCalledTimes(2);
 act(()=>connection('CHANNEL_ERROR'));expect(host.textContent).toBe('delayed');
 await act(async()=>connection('SUBSCRIBED'));expect(refresh).toHaveBeenCalledTimes(3);expect(host.textContent).toBe('connected');
});
test('callback identity changes do not recreate the socket; match filter changes do',async()=>{
 const first=jest.fn().mockResolvedValue(),latest=jest.fn().mockResolvedValue();
 act(()=>root.render(<Screen refresh={first} id="one"/>));
 expect(listeners[0].settings.filter).toBe('id=eq.one');expect(listeners[1].settings.filter).toBe('match_id=eq.one');
 act(()=>root.render(<Screen refresh={latest} id="one"/>));expect(supabase.channel).toHaveBeenCalledTimes(1);
 await act(async()=>listeners[0].callback());expect(latest).toHaveBeenCalledTimes(1);expect(first).not.toHaveBeenCalled();
 act(()=>root.render(<Screen refresh={latest} id="two"/>));expect(supabase.channel).toHaveBeenCalledTimes(2);expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
});
test('an event arriving during a read causes another read, rather than being dropped',async()=>{
 let release;const refresh=jest.fn().mockImplementationOnce(()=>new Promise(resolve=>release=resolve)).mockResolvedValue();
 act(()=>root.render(<Screen refresh={refresh}/>));act(()=>{listeners[0].callback();listeners[1].callback();listeners[1].callback();});
 expect(refresh).toHaveBeenCalledTimes(1);await act(async()=>{release();await Promise.resolve();});await flush();expect(refresh).toHaveBeenCalledTimes(2);
});
test('online, focus and visibility refresh data; offline shows delayed state; unmount cleans up',async()=>{
 const refresh=jest.fn().mockResolvedValue();act(()=>root.render(<Screen refresh={refresh}/>));
 act(()=>window.dispatchEvent(new Event('offline')));expect(host.textContent).toBe('delayed');
 await act(async()=>window.dispatchEvent(new Event('online')));await act(async()=>window.dispatchEvent(new Event('focus')));
 Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
 expect(refresh).toHaveBeenCalledTimes(3);
 act(()=>root.render(<span>left</span>));const count=refresh.mock.calls.length;
 act(()=>{window.dispatchEvent(new Event('focus'));connection('SUBSCRIBED');listeners[0].callback();});expect(refresh).toHaveBeenCalledTimes(count);expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
});

test('failed reads are marked delayed, and a later successful saved-state read recovers',async()=>{
 const refresh=jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
 act(()=>root.render(<Screen refresh={refresh}/>));await act(async()=>connection('SUBSCRIBED'));
 expect(host.textContent).toBe('delayed');await act(async()=>listeners[0].callback());expect(host.textContent).toBe('connected');
});
