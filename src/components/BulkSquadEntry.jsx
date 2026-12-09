import React, { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import supabase from '../lib/supabase';
import { MAIN_POSITIONS, MAX_BATCH_PLAYERS, parsePlayerLines, validatePlayerBatch, newBatchId } from '../utils/playerPositions';
const empty = () => ({ full_name: '', main_position: '', detailed_position: '' });
export default function BulkSquadEntry({ onSubmitted }) {
  const [rows, setRows] = useState([empty()]);
  const [paste, setPaste] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false), attempt = useRef(null);
  const change = (index, key, value) => setRows(prev => prev.map((p, i) => i === index ? { ...p, [key]: value } : p));
  const importLines = () => {
    const parsed = parsePlayerLines(paste);
    if (!parsed.length || parsed.length > MAX_BATCH_PLAYERS) { setMessage({ severity: 'error', text: 'Paste between 1 and 100 player lines.' }); return; }
    if (rows.some(p => p.full_name.trim() || p.main_position || p.detailed_position.trim()) && !window.confirm('Replace the current unsent player rows with this pasted list?')) return;
    setRows(parsed); setPaste(''); setMessage(null);
  };
  const submit = async e => {
    e.preventDefault(); if (sending.current) return;
    const error = validatePlayerBatch(rows);
    if (error) { setMessage({ severity: 'error', text: error }); return; }
    const players = rows.map(p => ({ full_name: p.full_name.trim().replace(/\s+/g, ' '), main_position: p.main_position, detailed_position: p.detailed_position.trim() || null }));
    const payload = { p_players: players, p_note: note.trim() || null }, key = JSON.stringify(payload);
    // Retain the reference across a failed/uncertain response. Repeating an
    // identical batch on this screen cannot create duplicate saved requests.
    if (attempt.current?.key !== key) attempt.current = { key, id: newBatchId() };
    sending.current = true; setBusy(true); setMessage(null);
    try {
      const { data, error: saveError } = await supabase.rpc('submit_squad_batch', { ...payload, p_batch_id: attempt.current.id });
      if (saveError) throw saveError;
      if (!Array.isArray(data) || data.length !== players.length) throw new Error('Could not confirm the batch. Keep this list and retry, or check Squad requests before starting a new batch.');
      setRows([empty()]); setNote(''); attempt.current = null;
      setMessage({ severity: 'success', text: `${data.length} player requests saved. Each player needs admin approval before joining the squad.` });
      try { await onSubmitted?.(); } catch { setMessage({ severity: 'warning', text: 'Batch saved, but the request list could not refresh. Do not submit it again.' }); }
    } catch (err) { setMessage({ severity: 'error', text: `${err.message || 'Batch not confirmed.'} Your list is kept. Retry unchanged to reuse the same batch reference. If you close this screen, check Squad requests before resubmitting.` }); }
    finally { sending.current = false; setBusy(false); }
  };
  return <Box>
    <Typography variant="body2" sx={{ mb: 2 }}>Submit up to 100 players together. Main position is required; detailed position is optional. This creates approval requests, not website accounts. The admin reviews each player.</Typography>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    <TextField multiline minRows={3} fullWidth label="Paste players (optional)" value={paste} disabled={busy} onChange={e => setPaste(e.target.value)}
      helperText="One per line: Name | Goalkeeper, Defender, Midfielder or Forward | optional detail. Tabs copied from a spreadsheet also work." placeholder={'Alex Banda | Defender | Centre-back\nJohn Phiri | Forward'} inputProps={{ maxLength: 26000 }} />
    <Button disabled={busy || !paste.trim()} onClick={importLines} sx={{ my: 1 }}>Load pasted list for review</Button>
    <Box component="form" onSubmit={submit} noValidate>
      <Typography sx={{ mb: 1, fontWeight: 700 }}>{rows.length} of 100 player rows</Typography>
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        {rows.map((p, i) => <Box key={i} data-bulk-player-row sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5, minWidth: 0, display: 'grid', gap: 1, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1.4fr) minmax(0,1fr) minmax(0,1.4fr) auto' }, alignItems: 'start' }}>
          <TextField required fullWidth label={`Player ${i + 1} name`} value={p.full_name} disabled={busy} onChange={e => change(i, 'full_name', e.target.value)} inputProps={{ maxLength: 150 }} />
          <TextField select required fullWidth label={`Player ${i + 1} main position`} value={p.main_position} disabled={busy} onChange={e => change(i, 'main_position', e.target.value)}>
            {MAIN_POSITIONS.map(pos => <MenuItem key={pos} value={pos}>{pos}</MenuItem>)}
          </TextField>
          <TextField fullWidth label={`Player ${i + 1} detail (optional)`} value={p.detailed_position} disabled={busy} onChange={e => change(i, 'detailed_position', e.target.value)} inputProps={{ maxLength: 100 }} />
          <Button disabled={busy || rows.length === 1} aria-label={`Remove player ${i + 1}`} onClick={() => setRows(prev => prev.filter((_, index) => index !== i))}>Remove</Button>
        </Box>)}
      </Box>
      <Button disabled={busy || rows.length >= MAX_BATCH_PLAYERS} onClick={() => setRows(prev => [...prev, empty()])} sx={{ my: 1 }}>Add another player</Button>
      <TextField fullWidth label="Note for admin about this batch (optional)" multiline value={note} disabled={busy} onChange={e => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} sx={{ my: 1 }} />
      <Button type="submit" variant="contained" disabled={busy} sx={{ mt: 1 }}>{busy ? 'Submitting batch…' : `Submit ${rows.length} player${rows.length === 1 ? '' : 's'} for approval`}</Button>
    </Box>
  </Box>;
}
