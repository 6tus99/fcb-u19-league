import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import MatchEventBoard from './MatchEventBoard';
let host,root,homeRecord,awayRecord,props;
const theme=createTheme({components:{MuiButtonBase:{defaultProps:{disableRipple:true}},MuiDialog:{defaultProps:{transitionDuration:0}}}});
const home={id:'home',name:'Home United',primary_color:'#3366cc'},away={id:'away',name:'Away Stars',primary_color:'#ff9900'};
const players=[{id:'h1',team_id:'home',full_name:'Alex Banda'},{id:'h2',team_id:'home',full_name:'John Phiri'},{id:'h3',team_id:'home',full_name:'Alex Banda'},{id:'a1',team_id:'away',full_name:'Peter Mbewe'}];
beforeEach(()=>{
 global.IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
 homeRecord=jest.fn().mockResolvedValue(true);awayRecord=jest.fn().mockResolvedValue(true);
 props={home,away,players,disabled:false,status:'live',onHomeRecord:homeRecord,onAwayRecord:awayRecord};
 act(()=>root.render(<ThemeProvider theme={theme}><MatchEventBoard {...props}/></ThemeProvider>));
});
afterEach(()=>{act(()=>root.unmount());host.remove();delete global.IS_REACT_ACT_ENVIRONMENT;});
const button=(name,scope=document)=>[...scope.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent)===name);
const click=async element=>{expect(element).toBeTruthy();await act(async()=>{element.click();await Promise.resolve();});};
const render=()=>act(()=>root.render(<ThemeProvider theme={theme}><MatchEventBoard {...props}/></ThemeProvider>));
test('mirrors five supported actions on both sides and renders the full pitch without fake GPS',()=>{
 for(const side of ['home','away'])expect(host.querySelector(`[data-team-actions="${side}"]`).querySelectorAll('button')).toHaveLength(5);
 expect(host.querySelector('svg[role=img]').getAttribute('aria-label')).toMatch(/positions are not tracked/);
 expect(host.textContent).not.toMatch(/GPS|Synced/);
});
test('home action offers only home players and preserves the selected ID even for duplicate names',async()=>{
 await click(button('Goal — Home United'));
 const dialog=document.querySelector('[role=dialog]');expect(dialog.textContent).toContain('John Phiri');expect(dialog.textContent).not.toContain('Peter Mbewe');
 const matches=[...dialog.querySelectorAll('button')].filter(b=>b.getAttribute('aria-label')==='Record Goal for Alex Banda');expect(matches).toHaveLength(2);
 await click(matches[1]);expect(homeRecord).toHaveBeenCalledWith('goal',{id:'h3',full_name:'Alex Banda'});expect(awayRecord).not.toHaveBeenCalled();
});
test('away foul records the selected away player immediately',async()=>{
 await click(button('Foul — Away Stars'));await click(button('Record Foul for Peter Mbewe'));
 expect(awayRecord).toHaveBeenCalledWith('foul',{id:'a1',full_name:'Peter Mbewe'});expect(homeRecord).not.toHaveBeenCalled();
});
test('double tapping a player while saving creates only one request',async()=>{
 let release;homeRecord.mockImplementation(()=>new Promise(resolve=>release=resolve));
 await click(button('Goal — Home United'));const target=button('Record Goal for John Phiri');
 await act(async()=>{target.click();target.click();await Promise.resolve();});expect(homeRecord).toHaveBeenCalledTimes(1);
 await act(async()=>release(true));
});
test('failed save retains the roster so the user can retry; saved state is never simulated',async()=>{
 awayRecord.mockResolvedValue(false);props.error='Server refused event';render();
 await click(button('Red card — Away Stars'));await click(button('Record Red card for Peter Mbewe'));
 expect(document.querySelector('[role=dialog]').textContent).toContain('Server refused event');expect(button('Record Red card for Peter Mbewe').disabled).toBe(false);
});
test('scheduled/finalised/recording state can disable both teams without changing match data',()=>{
 props.disabled=true;render();expect([...host.querySelectorAll('button')].every(b=>b.disabled)).toBe(true);expect(homeRecord).not.toHaveBeenCalled();expect(awayRecord).not.toHaveBeenCalled();
});
test('approved name-only squad player can be selected without a website account',async()=>{
 props.players=[...players,{id:'squad-1',squad_player_id:'squad-1',profile_id:null,team_id:'home',full_name:'Name Only Player'}];render();
 await click(button('Goal — Home United'));expect(document.querySelector('[role=dialog]').textContent).toContain('Squad only');
 await click(button('Record Goal for Name Only Player'));
 expect(homeRecord).toHaveBeenCalledWith('goal',{id:'squad-1',full_name:'Name Only Player'});
});
