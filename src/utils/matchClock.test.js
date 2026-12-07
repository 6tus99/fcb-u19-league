import { HALF_MS, matchClockState, formatClock } from './matchClock';
const start=Date.parse('2026-09-22T12:00:00Z');
const live={status:'live',started_at:new Date(start).toISOString(),second_half_started_at:null,half_ended_at:null};
test('forty-minute regulation clock and separate added time need no allowance event',()=>{
 expect(matchClockState(live,start+HALF_MS-1000)).toMatchObject({main:'39:59',added:null,running:true,half:1});
 expect(matchClockState(live,start+HALF_MS)).toMatchObject({main:'40:00',added:'00:00',running:true});
 expect(matchClockState(live,start+HALF_MS+91000)).toMatchObject({main:'40:00',added:'01:31',autoMinute:41});
});
test('explicit half time freezes both counters until second half starts',()=>{
 const snapshot={...live,half_ended_at:new Date(start+HALF_MS+120000).toISOString()};
 expect(matchClockState(snapshot,start+80*60000)).toMatchObject({main:'40:00',added:'02:00',label:'Half time',running:false});
 snapshot.second_half_started_at=new Date(start+60*60000).toISOString();
 expect(matchClockState(snapshot,start+60*60000)).toMatchObject({main:'00:00',added:null,half:2,running:true,autoMinute:40});
 expect(matchClockState(snapshot,start+100*60000+45000)).toMatchObject({main:'40:00',added:'00:45',half:2,autoMinute:80});
});
test('finished match does not keep ticking and unknown start times are not invented',()=>{
 expect(matchClockState({...live,status:'finished'},start+HALF_MS)).toMatchObject({finished:true,running:false});
 expect(matchClockState({...live,started_at:null},start)).toMatchObject({unavailable:true,running:false});
 expect(matchClockState({...live,status:'scheduled'},start)).toBeNull();
});
test('same server snapshot and time produce same display regardless of device date',()=>{
 const now=jest.spyOn(Date,'now').mockReturnValue(start-86400000);
 const a=matchClockState(live,start+123000);now.mockReturnValue(start+86400000);
 expect(matchClockState(live,start+123000)).toEqual(a);now.mockRestore();
});
test('reopening a page catches up from timestamps, rather than resetting or counting callbacks',()=>{
 expect(matchClockState(live,start+5*60000).main).toBe('05:00');
 expect(matchClockState(live,start+12*60000).main).toBe('12:00');
 expect(formatClock(-1000)).toBe('00:00');
});
