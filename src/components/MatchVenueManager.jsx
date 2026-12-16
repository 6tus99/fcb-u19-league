import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import GlassCard from './GlassCard';
import supabase from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { venueLinks, venuePayload } from '../utils/matchVenues';
const EMPTY = { name: '', area: '', latitude: '', longitude: '', entrance_notes: '', confirmed: false };
export default function MatchVenueManager({ onSaved }) {
  const { profile } = useAuth();
  const [rows, setRows] = useState([]), [id, setId] = useState(''), [revision, setRevision] = useState(null), [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  const saving = useRef(false);
  const load = useCallback(async () => {
    try { const { data, error } = await supabase.from('match_venues').select('*').order('name'); if (error) throw error; setRows(data || []); setLoaded(true); }
    catch { setLoaded(false); setMessage({ severity: 'error', text: 'Saved venues could not load. Check venue setup or retry.' }); }
  }, []);
  useEffect(() => { if (profile?.role === 'admin') load(); }, [profile?.role, load]);
  if (profile?.role !== 'admin') return null;
  const select = value => {
    setId(value); setMessage(null);
    const row = rows.find(v => v.id === value); setRevision(row?.revision ?? null);
    setForm(row ? { ...row, latitude: row.latitude ?? '', longitude: row.longitude ?? '' } : EMPTY);
  };
  const field = key => ({ value: form[key], onChange: e => setForm(prev => ({ ...prev, [key]: e.target.value })) });
  const save = async e => {
    e.preventDefault(); if (saving.current || !loaded) return;
    saving.current = true; setBusy(true); setMessage(null);
    try {
      const payload = venuePayload(form);
      const query = id ? supabase.from('match_venues').update(payload).eq('id', id).eq('revision', revision) : supabase.from('match_venues').insert(payload);
      const { data, error } = await query.select('*'); if (error) throw error;
      if (!data?.length) throw new Error('This venue changed on another screen. Reload venues and reselect it before saving. Your draft has been kept.');
      const row = data[0]; setId(row.id); setRevision(row.revision); setForm({ ...row, latitude: row.latitude ?? '', longitude: row.longitude ?? '' });
      await load(); onSaved?.(); setMessage({ severity: 'success', text: 'Venue saved. Existing fixtures were not reassigned. Select this saved venue when editing or scheduling a match.' });
    } catch (error) { setMessage({ severity: 'error', text: error.message || 'Could not save. Your venue draft has been kept.' }); }
    finally { saving.current = false; setBusy(false); }
  };
  const preview = (() => { try { return venueLinks(venuePayload(form)); } catch { return null; } })();
  return <GlassCard title="Saved venue directory" sx={{ mb: 3 }}>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Admin only. Save a ground once, then select it for fixtures. Coordinates must be checked against the actual ground; never guess an entrance. Changing a shared venue updates its linked matches. Old fixture names stay unchanged.</Typography>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
      <TextField select label="Edit saved venue" value={id} disabled={busy} onChange={e => select(e.target.value)} sx={{ flex: '1 1 220px' }}><MenuItem value="">Create a new venue</MenuItem>{rows.map(v => <MenuItem key={v.id} value={v.id}>{v.name}{v.confirmed ? '' : ' — pin unconfirmed'}</MenuItem>)}</TextField>
      <Button disabled={busy} onClick={load}>Reload venues</Button>
    </Box>
    <Box component="form" onSubmit={save} sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      <TextField required label="Ground name" {...field('name')} disabled={busy} inputProps={{ maxLength: 120 }} />
      <TextField label="Area / address" {...field('area')} disabled={busy} inputProps={{ maxLength: 160 }} />
      <TextField label="Latitude" {...field('latitude')} disabled={busy} placeholder="e.g. -15.799068" helperText="Decimal degrees, −90 to 90" inputProps={{ inputMode: 'decimal' }} />
      <TextField label="Longitude" {...field('longitude')} disabled={busy} placeholder="e.g. 35.034637" helperText="Decimal degrees, −180 to 180" inputProps={{ inputMode: 'decimal' }} />
      <TextField label="Entrance / arrival notes" multiline minRows={2} {...field('entrance_notes')} disabled={busy} inputProps={{ maxLength: 500 }} sx={{ gridColumn: '1 / -1' }} />
      <FormControlLabel sx={{ gridColumn: '1 / -1' }} control={<Checkbox checked={Boolean(form.confirmed)} disabled={busy} onChange={e => setForm(prev => ({ ...prev, confirmed: e.target.checked }))} />} label="I have checked this location pin. Enable map and directions." />
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', gridColumn: '1 / -1' }}>
        <Button type="submit" variant="contained" disabled={busy || !loaded}>{busy ? 'Saving venue…' : 'Save venue'}</Button>
        {preview && <Button component="a" href={preview.map} target="_blank" rel="noopener noreferrer">Check pin in OpenStreetMap</Button>}
        <Button disabled={busy} onClick={() => select('')}>New venue</Button>
      </Box>
    </Box>
  </GlassCard>;
}
