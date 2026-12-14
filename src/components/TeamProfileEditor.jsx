import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import { useAuth } from '../context/AuthContext';
import supabase from '../lib/supabase';
import { TEAM_IMAGE_BUCKET, TEAM_BIO_LIMIT, teamImageUrl, prepareTeamImage, canEditTeamProfile } from '../utils/teamBranding';
import { newBatchId } from '../utils/playerPositions';
function ImagePreview({ file, path, kind }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url);
  }, [file]);
  const src = preview || teamImageUrl(path);
  return src ? <Box component="img" alt={`${file ? 'Selected' : 'Current'} ${kind}`} src={src} sx={{ display: 'block', width: kind === 'logo' ? 80 : '100%', maxHeight: 140, objectFit: kind === 'logo' ? 'contain' : 'cover', borderRadius: 2, my: 1 }} /> : null;
}
export default function TeamProfileEditor({ team, onSaved }) {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get('teamProfile') === team.id);
  const [current, setCurrent] = useState(team), [bio, setBio] = useState(team.profile_bio || '');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(null);
  const [files, setFiles] = useState({}), [removed, setRemoved] = useState({});
  const lock = useRef(false), uploads = useRef({});
  if (!canEditTeamProfile(profile, team.id)) return null;
  const start = () => { setCurrent(team); setBio(team.profile_bio || ''); setFiles({}); setRemoved({}); uploads.current = {}; setMessage(null); setOpen(true); };
  const close = () => { if (lock.current) return; setOpen(false); if (params.has('teamProfile')) { const next = new URLSearchParams(params); next.delete('teamProfile'); setParams(next, { replace: true }); } };
  const save = async () => {
    if (lock.current) return;
    if (bio.trim().length > TEAM_BIO_LIMIT) return setMessage({ severity: 'error', text: 'Team bio must be at most 500 characters.' });
    lock.current = true; setBusy(true); setMessage(null);
    try {
      const next = {};
      for (const kind of ['logo', 'cover']) {
        next[kind] = removed[kind] ? null : current[`${kind}_path`] || null;
        if (!files[kind]) continue;
        let upload = uploads.current[kind];
        if (!upload || upload.file !== files[kind]) {
          const blob = await prepareTeamImage(files[kind], kind);
          upload = { file: files[kind], blob, path: `${team.id}/${profile.id}/${kind}-${newBatchId()}.${blob.type === 'image/png' ? 'png' : 'webp'}`, saved: false };
          uploads.current[kind] = upload;
        }
        if (!upload.saved) {
          const { error } = await supabase.storage.from(TEAM_IMAGE_BUCKET).upload(upload.path, upload.blob, { contentType: upload.blob.type, upsert: false, cacheControl: '31536000' });
          if (error) throw new Error('Image upload was not confirmed. Your published team profile has not been changed. Check your connection and retry; if it reports an existing object, reopen this editor.');
          upload.saved = true;
        }
        next[kind] = upload.path;
      }
      const { data, error } = await supabase.rpc('update_team_profile', { p_team_id: team.id, p_logo_path: next.logo, p_cover_path: next.cover, p_profile_bio: bio.trim() || null, p_expected_updated_at: current.branding_updated_at || null });
      if (error) throw error;
      if (!data || data.id !== team.id || data.logo_path !== next.logo || data.cover_path !== next.cover) throw new Error('Could not confirm the team profile save. Close and reopen to check the saved profile before trying again.');
      setCurrent(prev => ({ ...prev, ...data })); setFiles({}); setRemoved({}); uploads.current = {};
      setMessage({ severity: 'success', text: 'Team profile saved.' });
      try { const refreshed = await onSaved?.(); if (refreshed === false) throw new Error(); } catch { setMessage({ severity: 'warning', text: 'Profile saved, but the surrounding page could not refresh. Reload the page to see it.' }); }
    } catch (error) { setMessage({ severity: 'error', text: error.message || 'Could not save the team profile. Your selected files and bio are kept here for retry.' }); }
    finally { lock.current = false; setBusy(false); }
  };
  return <>
    <Button variant="outlined" onClick={start}>Edit team profile</Button>
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth aria-labelledby={`team-editor-${team.id}`}>
      <DialogTitle id={`team-editor-${team.id}`}>Edit team profile — {team.name}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Upload your club logo and cover photo. JPG, PNG or WebP, up to 10 MB before processing. Saved images are publicly viewable. Wide photos work best for covers; the centre is shown on smaller screens.</Typography>
        {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
        {['logo', 'cover'].map(kind => <Box key={kind} sx={{ mb: 2, p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
          <Typography sx={{ fontWeight: 800, textTransform: 'capitalize' }}>{kind === 'logo' ? 'Club logo' : 'Cover photo'}</Typography>
          {!removed[kind] && <ImagePreview file={files[kind]} path={current[`${kind}_path`]} kind={kind} />}
          <Button component="label" disabled={busy} size="small">Choose {kind === 'logo' ? 'logo' : 'cover'}
            <input hidden type="file" aria-label={`Choose team ${kind}`} accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => {
              const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
              setFiles(prev => ({ ...prev, [kind]: file })); setRemoved(prev => ({ ...prev, [kind]: false })); setMessage(null);
            }} />
          </Button>
          <Button disabled={busy} size="small" onClick={() => { setRemoved(prev => ({ ...prev, [kind]: true })); setFiles(prev => ({ ...prev, [kind]: null })); }}>Remove {kind}</Button>
          <Typography variant="caption" display="block" sx={{ overflowWrap: 'anywhere' }}>{removed[kind] ? 'Will be removed from the profile when you save.' : files[kind]?.name || 'No new file selected.'}</Typography>
        </Box>)}
        <TextField fullWidth multiline minRows={3} label="About the team (optional)" value={bio} disabled={busy} onChange={e => setBio(e.target.value)} inputProps={{ maxLength: TEAM_BIO_LIMIT }} helperText={`${bio.length}/${TEAM_BIO_LIMIT} characters. Team names, membership and results are not changed here.`} />
      </DialogContent>
      <DialogActions><Button onClick={close} disabled={busy}>Close</Button><Button onClick={save} variant="contained" disabled={busy}>{busy ? 'Saving team profile…' : 'Save team profile'}</Button></DialogActions>
    </Dialog>
  </>;
}
