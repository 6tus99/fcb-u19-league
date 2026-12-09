import React, { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import supabase from '../lib/supabase';
import { MAIN_POSITIONS } from '../utils/playerPositions';
// Existing approved squad player, or the signed-in member's own profile.
export default function PlayerPositionEditor({ player, ownProfileId, onSaved }) {
  const [current, setCurrent] = useState(null), [position, setPosition] = useState(''), [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(null), [loading, setLoading] = useState(true);
  const lock = useRef(false);
  const squadId = player?.squad_player_id || null, profileId = ownProfileId || (!squadId ? player?.id : null);
  useEffect(() => {
    let active = true; setLoading(true); setMessage(null);
    const load = async () => {
      try {
        const { data, error } = await supabase.from(squadId ? 'squad_players' : 'profiles').select('*').eq('id', squadId || profileId).maybeSingle();
        if (error || !data) throw error || new Error('Player details could not be loaded.');
        if (!active) return;
        setCurrent(data); setPosition(data.main_position || ''); setDetail(data.detailed_position || '');
      } catch (e) { if (active) { setCurrent(null); setMessage({ severity: 'error', text: e.message }); } }
      finally { if (active) setLoading(false); }
    };
    load(); return () => { active = false; };
  }, [squadId, profileId]);
  const save = async () => {
    if (lock.current || !current || !MAIN_POSITIONS.includes(position)) return;
    lock.current = true; setBusy(true); setMessage(null);
    try {
      const { data, error } = await supabase.rpc('update_player_position', {
        p_main_position: position, p_detailed_position: detail.trim() || null,
        p_squad_player_id: squadId, p_profile_id: squadId ? null : profileId,
        p_expected_updated_at: current.position_updated_at || null,
      });
      if (error) throw error;
      if (!data || data.main_position !== position) throw new Error('Could not confirm position update. Close and reopen before retrying.');
      setCurrent(prev => ({ ...prev, ...data })); setMessage({ severity: 'success', text: 'Playing position saved.' });
      try { await onSaved?.(); } catch { setMessage({ severity: 'warning', text: 'Position saved; the surrounding screen could not refresh yet.' }); }
    } catch (e) { setMessage({ severity: 'error', text: e.message || 'Could not save position.' }); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Box sx={{ display: 'grid', gap: 1.5, mt: 2, minWidth: 0 }}>
    <Typography sx={{ fontWeight: 800 }}>Playing position{player?.full_name ? ` — ${player.full_name}` : ''}</Typography>
    <Typography variant="caption" color="text.secondary">Choose a main position. Optional details can describe centre-back, winger, striker or another speciality. These details do not change account roles or team membership.</Typography>
    {message && <Alert severity={message.severity}>{message.text}</Alert>}
    {loading ? <Typography>Loading playing position…</Typography> : <>
      <TextField select fullWidth label="Main playing position" value={position} disabled={busy || !current} onChange={e => setPosition(e.target.value)}>
        {MAIN_POSITIONS.map(pos => <MenuItem key={pos} value={pos}>{pos}</MenuItem>)}
      </TextField>
      <TextField fullWidth label="Detailed position (optional)" value={detail} disabled={busy || !current} onChange={e => setDetail(e.target.value)} inputProps={{ maxLength: 100 }} helperText="Optional — leave blank if not needed." />
      <Button onClick={save} disabled={busy || !current || !position} variant="outlined">{busy ? 'Saving position…' : 'Save playing position'}</Button>
    </>}
  </Box>;
}
