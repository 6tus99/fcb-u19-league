import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import StatTile from './StatTile';
let host,root;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);});
afterEach(()=>{act(()=>root.unmount());host.remove();delete global.IS_REACT_ACT_ENVIRONMENT;});
test('navigation tiles are actual links with their destination and accessible label',()=>{
 act(()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><StatTile label="Points" value={5} to="/standings?detail=1"/></MemoryRouter>));
 expect(host.querySelector('a').getAttribute('href')).toBe('/standings?detail=1');expect(host.querySelector('a').getAttribute('aria-label')).toBe('Points: 5');
});
test('in-page squad action is an actual keyboard-focusable button, not a decorative div',()=>{
 const click=jest.fn();act(()=>root.render(<StatTile label="Squad size" value={21} onClick={click}/>));
 expect(host.querySelector('button').type).toBe('button');act(()=>host.querySelector('button').click());expect(click).toHaveBeenCalledTimes(1);
});
