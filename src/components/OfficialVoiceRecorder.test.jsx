import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import OfficialVoiceRecorder from './OfficialVoiceRecorder';
let root,host,tracks,recorded,onRecording;
const theme=createTheme({components:{MuiButtonBase:{defaultProps:{disableRipple:true}}}});
const nativeMedia=global.MediaRecorder;
const nativeDevices=navigator.mediaDevices;
beforeEach(()=>{
 global.IS_REACT_ACT_ENVIRONMENT=true;jest.useFakeTimers();
 tracks={stop:jest.fn()};recorded=jest.fn();onRecording=jest.fn();
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:jest.fn().mockResolvedValue({getTracks:()=>[tracks]})}});
 global.MediaRecorder=class {
  static isTypeSupported(){return true;}
  constructor(){this.mimeType='audio/webm';this.state='inactive';}
  start(){this.state='recording';}
  stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['voice'],{type:this.mimeType})});this.onstop?.();}
 };
 host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
 act(()=>root.render(<ThemeProvider theme={theme}><OfficialVoiceRecorder disabled={false} onRecorded={recorded} onRecording={onRecording}/></ThemeProvider>));
});
afterEach(()=>{act(()=>root.unmount());host.remove();jest.useRealTimers();global.MediaRecorder=nativeMedia;Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:nativeDevices});delete global.IS_REACT_ACT_ENVIRONMENT;});
const click=async()=>{await act(async()=>{host.querySelector('button').click();await Promise.resolve();});};
test('stop creates a playable blob and releases microphone tracks',async()=>{
 await click();expect(host.textContent).toContain('Stop recording');await click();
 expect(recorded).toHaveBeenCalledTimes(1);expect(recorded.mock.calls[0][0].type).toBe('audio/webm');expect(tracks.stop).toHaveBeenCalled();expect(onRecording).toHaveBeenLastCalledWith(false);
});
test('recording automatically stops at five minutes',async()=>{
 await click();act(()=>jest.advanceTimersByTime(300000));expect(recorded).toHaveBeenCalledTimes(1);expect(tracks.stop).toHaveBeenCalled();
});
test('microphone denial leaves a useful upload alternative and no active recording',async()=>{
 navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(new Error('denied'));await click();
 expect(host.textContent).toContain('attach an audio file');expect(recorded).not.toHaveBeenCalled();expect(onRecording).toHaveBeenLastCalledWith(false);
});
test('unmount stops the microphone without delivering a late recording',async()=>{
 await click();act(()=>root.render(<ThemeProvider theme={theme}><span>Left editor</span></ThemeProvider>));
 expect(tracks.stop).toHaveBeenCalled();expect(recorded).not.toHaveBeenCalled();
});
