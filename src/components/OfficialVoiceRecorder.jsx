import React, { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';

export const VOICE_LIMIT = 10 * 1024 * 1024;
export const RECORD_SECONDS = 300;
export default function OfficialVoiceRecorder({ disabled, onRecording, onRecorded }) {
  const starting = useRef(false);
  const recorder = useRef(null), stream = useRef(null), mounted = useRef(true), elapsed = useRef(0);
  const callbacks = useRef({ onRecording, onRecorded }); callbacks.current = { onRecording, onRecorded };
  const [requesting, setRequesting] = useState(false);
  const [running, setRunning] = useState(false), [seconds, setSeconds] = useState(0), [error, setError] = useState('');
  const stop = () => { if (recorder.current?.state === 'recording') recorder.current.stop(); };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current) recorder.current.onstop = null;
      stop(); stream.current?.getTracks().forEach(t => t.stop());
      callbacks.current.onRecording(false);
    };
  }, []);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => { elapsed.current += 1; setSeconds(elapsed.current); if (elapsed.current >= RECORD_SECONDS) stop(); }, 1000);
    return () => clearInterval(id);
  }, [running]);
  const start = async () => {
    if (starting.current || recorder.current?.state === 'recording') return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording needs a supported browser and HTTPS (or localhost). You can attach an audio file instead.'); return;
    }
    starting.current=true; setRequesting(true); callbacks.current.onRecording(true);
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { input.getTracks().forEach(t => t.stop()); return; }
      stream.current = input;
      const mime = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported(m));
      const rec = mime ? new MediaRecorder(input, { mimeType: mime }) : new MediaRecorder(input);
      const chunks = []; let bytes = 0;
      recorder.current = rec; elapsed.current = 0; setSeconds(0);
      rec.ondataavailable = e => { if (e.data.size) { chunks.push(e.data); bytes += e.data.size; if (bytes > VOICE_LIMIT) stop(); } };
      rec.onerror = () => { input.getTracks().forEach(t => t.stop()); callbacks.current.onRecording(false); if (mounted.current) { setRunning(false); setError('Recording failed. Please try again or attach an audio file.'); } };
      rec.onstop = () => {
        input.getTracks().forEach(t => t.stop()); callbacks.current.onRecording(false);
        if (!mounted.current) return;
        setRunning(false);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (!blob.size || blob.size > VOICE_LIMIT) { setError('Recording is empty or over 10 MB. Record a shorter report.'); return; }
        callbacks.current.onRecorded(blob);
      };
      rec.start(500); setRunning(true); callbacks.current.onRecording(true);
    } catch {
      callbacks.current.onRecording(false);
      stream.current?.getTracks().forEach(t => t.stop());
      if(mounted.current) setError('Could not access the microphone. Allow microphone access, or attach an audio file.');
    } finally {
      starting.current=false; if(mounted.current)setRequesting(false);
    }
  };
  return <Box>
    <Button disabled={requesting || (disabled && !running)} variant={running ? 'contained' : 'outlined'} color={running ? 'error' : 'primary'} onClick={running ? stop : start}>
      {running ? `Stop recording (${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2,'0')})` : requesting ? 'Allow microphone access…' : 'Record voice report'}
    </Button>
    <Typography variant="caption" display="block" sx={{ mt: .5 }}>Up to 5 minutes / 10 MB. Listen before saving or submitting. No automatic transcription.</Typography>
    {error && <Alert severity="warning" sx={{ mt: 1 }}>{error}</Alert>}
  </Box>;
}
