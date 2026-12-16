import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import GlassCard from './GlassCard';
import supabase from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { coordinatesValid, parseVenueLocation, venueLinks, venuePayload, venueSearchLinks } from '../utils/matchVenues';
const EMPTY = { name: '', area: '', latitude: '', longitude: '', entrance_notes: '', confirmed: false };
export default function MatchVenueManager({ onSaved }) {
  const { profile } = useAuth();
  const [rows, setRows] = useState([]), [id, setId] = useState(''), [revision, setRevision] = useState(null), [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  const [locationText, setLocationText] = useState(''), [locationError, setLocationError] = useState(''), [previewOpen, setPreviewOpen] = useState(false), [advancedOpen, setAdvancedOpen] = useState(false);
  const saving = useRef(false);
  const load = useCallback(async () => {
    try { const { data, error } = await supabase.from('match_venues').select('*').order('name'); if (error) throw error; setRows(data || []); setLoaded(true); }
    catch { setLoaded(false); setMessage({ severity: 'error', text: 'Saved venues could not load. Check venue setup or retry.' }); }
  }, []);
  useEffect(() => { if (profile?.role === 'admin') load(); }, [profile?.role, load]);
  if (profile?.role !== 'admin') return null;
  const select = value => {
    setId(value); setMessage(null); setLocationText(''); setLocationError(''); setPreviewOpen(false); setAdvancedOpen(false);
    const row = rows.find(v => v.id === value); setRevision(row?.revision ?? null);
    setForm(row ? { ...row, latitude: row.latitude ?? '', longitude: row.longitude ?? '' } : EMPTY);
  };
  const field = key => ({ value: form[key], onChange: e => {
    const value = e.target.value;
    setForm(prev => ({ ...prev, [key]: value, ...(['name', 'area', 'latitude', 'longitude'].includes(key) ? { confirmed: false } : {}) }));
    if (['latitude', 'longitude'].includes(key)) { setLocationText(''); setPreviewOpen(false); setLocationError(''); }
  } });
  const previewLocation = () => {
    setLocationError(''); setPreviewOpen(false);
    try {
      let point;
      if (locationText.trim()) point = parseVenueLocation(locationText);
      else {
        const lat = String(form.latitude).trim(), lon = String(form.longitude).trim();
        if (!lat || !lon || !coordinatesValid(Number(lat), Number(lon))) throw new Error('Paste a map location first, or enter both coordinates under Advanced.');
        point = { latitude: Number(lat), longitude: Number(lon) };
      }
      setForm(prev => ({ ...prev, ...point, confirmed: false })); setPreviewOpen(true);
    } catch (error) { setForm(prev => ({ ...prev, confirmed: false })); setLocationError(error.message); }
  };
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
  const preview = venueLinks({ ...form, latitude: Number(form.latitude), longitude: Number(form.longitude), confirmed: String(form.latitude).trim() !== '' && String(form.longitude).trim() !== '' });
  const search = venueSearchLinks(form.name, form.area);
  return <GlassCard title="Saved venue directory" sx={{ mb: 3 }}>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Admin only. Find the ground on maps, paste its location, preview the pin and confirm. Save once, then select it for fixtures. Updating a shared venue affects linked matches; old fixture names stay unchanged.</Typography>
    {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
    <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
      <TextField select label="Edit saved venue" value={id} disabled={busy} onChange={e => select(e.target.value)} sx={{ flex: '1 1 220px' }}><MenuItem value="">Create a new venue</MenuItem>{rows.map(v => <MenuItem key={v.id} value={v.id}>{v.name}{v.confirmed ? '' : ' — pin unconfirmed'}</MenuItem>)}</TextField>
      <Button disabled={busy} onClick={load}>Reload venues</Button>
    </Box>
    <Box component="form" onSubmit={save} sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      <TextField required label="Ground name" {...field('name')} disabled={busy} inputProps={{ maxLength: 120 }} />
      <TextField label="Area / address" {...field('area')} disabled={busy} inputProps={{ maxLength: 160 }} />
      <Box sx={{ gridColumn: '1 / -1', border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2, minWidth: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>1. Find the ground on maps</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Type a ground name and area above, then find the correct place. Search opens an external maps service, not an automatic pin selection.</Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button component="a" href={form.name.trim() ? search.google : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={busy || !form.name.trim()} onClick={e => { if (busy || !form.name.trim()) e.preventDefault(); }} sx={busy || !form.name.trim() ? { opacity: .5, pointerEvents: 'none' } : {}} variant="outlined">Find on Google Maps</Button>
          <Button component="a" href={form.name.trim() ? search.apple : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={busy || !form.name.trim()} onClick={e => { if (busy || !form.name.trim()) e.preventDefault(); }} sx={busy || !form.name.trim() ? { opacity: .5, pointerEvents: 'none' } : {}} variant="outlined">Find on Apple Maps</Button>
        </Box>
        <Typography variant="body2" sx={{ mt: 1 }}>Google Maps: select the actual ground, then right-click the pin on a computer, or long-press it on a phone. Copy the coordinates, such as −15.799068, 35.0346369. With Apple Maps, copy a full place link if it contains the location.</Typography>
        <Typography variant="subtitle1" sx={{ fontWeight: 800, mt: 2, mb: 1 }}>2. Paste location → preview</Typography>
        <TextField fullWidth label="Paste map location" value={locationText} disabled={busy} placeholder="-15.799068, 35.0346369 or a full place link" onChange={e => { setLocationText(e.target.value); setLocationError(''); setPreviewOpen(false); setForm(prev => ({ ...prev, latitude: '', longitude: '', confirmed: false })); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); previewLocation(); } }} inputProps={{ maxLength: 4096 }} helperText="Short share links may not include a pin. If rejected, open the link in maps and copy the coordinates instead." />
        <Button disabled={busy} onClick={previewLocation} variant="contained" sx={{ mt: 1 }}>Preview location</Button>
        {locationError && <Alert severity="warning" sx={{ mt: 1 }}>{locationError}</Alert>}
        {previewOpen && preview && <Box data-admin-venue-preview sx={{ mt: 2 }}>
          <Typography sx={{ fontWeight: 800 }}>3. Check the pin, then confirm below</Typography>
          <Box component="iframe" title="Venue location preview" key={`${form.latitude}:${form.longitude}`} src={preview.embed} referrerPolicy="no-referrer" loading="lazy" sx={{ mt: 1, width: '100%', height: 280, border: 0, borderRadius: 2 }} />
          <Typography variant="caption" display="block">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>. Preview loads OpenStreetMap, not a route or live navigation. Confirm the actual ground/entrance; do not rely only on its name.</Typography>
          <Button component="a" href={preview.map} target="_blank" rel="noopener noreferrer">Open preview in maps</Button>
          <Typography variant="caption" display="block">Saved pin: {form.latitude}, {form.longitude}. If the preview is blank, use the external map to check the pin before confirming.</Typography>
        </Box>}
      </Box>
      <Accordion expanded={advancedOpen} onChange={(_, value) => setAdvancedOpen(value)} disableGutters sx={{ gridColumn: '1 / -1', minWidth: 0, border: '1px solid', borderColor: 'divider', borderRadius: 2, '&:before': { display: 'none' } }}>
        <AccordionSummary aria-controls="venue-advanced-coordinates" id="venue-advanced-heading"><Typography>Advanced: manual coordinates</Typography></AccordionSummary>
        <AccordionDetails id="venue-advanced-coordinates" sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <TextField label="Latitude" {...field('latitude')} disabled={busy} helperText="Decimal degrees, −90 to 90" inputProps={{ inputMode: 'decimal' }} />
          <TextField label="Longitude" {...field('longitude')} disabled={busy} helperText="Decimal degrees, −180 to 180" inputProps={{ inputMode: 'decimal' }} />
        </AccordionDetails>
      </Accordion>
      <TextField label="Entrance / arrival notes" multiline minRows={2} {...field('entrance_notes')} disabled={busy} inputProps={{ maxLength: 500 }} sx={{ gridColumn: '1 / -1' }} />
      <FormControlLabel sx={{ gridColumn: '1 / -1' }} control={<Checkbox checked={Boolean(form.confirmed)} disabled={busy || (!previewOpen && !form.confirmed)} onChange={e => setForm(prev => ({ ...prev, confirmed: e.target.checked }))} />} label="I have checked this location pin. Enable map and directions." />
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', gridColumn: '1 / -1' }}>
        <Button type="submit" variant="contained" disabled={busy || !loaded}>{busy ? 'Saving venue…' : 'Save venue'}</Button>
        <Button disabled={busy} onClick={() => select('')}>New venue</Button>
      </Box>
    </Box>
  </GlassCard>;
}
