import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Typography } from '@mui/material';
import GlassCard from './GlassCard';
import supabase from '../lib/supabase';
import { venueReady, venueLinks, venueCopyText } from '../utils/matchVenues';

export default function MatchVenueCard({ match }) {
  const [result, setResult] = useState({ id: null, venue: null, error: '', loading: false });
  const [mapLoaded, setMapLoaded] = useState(false), [copied, setCopied] = useState(''), [copyError, setCopyError] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setMapLoaded(false); setCopied(''); setCopyError(false);
    if (!match.venue_id) { setResult({ id: null, venue: null, error: '', loading: false }); return () => { active = false; }; }
    setResult({ id: match.venue_id, venue: null, error: '', loading: true });
    const load = () => {
      supabase.from('match_venues').select('*').eq('id', match.venue_id).maybeSingle().then(({ data, error }) => {
        if (active) setResult({ id: match.venue_id, venue: error ? null : data, error: error ? 'The saved venue could not load. Retry before relying on its map.' : '', loading: false });
      }).catch(() => { if (active) setResult({ id: match.venue_id, venue: null, error: 'The saved venue could not load. Please retry.', loading: false }); });
    };
    const visible = () => { if (document.visibilityState !== 'hidden') load(); };
    load(); const timer = setInterval(visible, 30000);
    window.addEventListener('focus', visible); document.addEventListener('visibilitychange', visible);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible); };

  }, [match.venue_id, retry]);
  // Do not leave a previous fixture's pin visible while a different venue loads.
  const venue = result.id === match.venue_id ? result.venue : null, links = venueLinks(venue);
  const copy = async () => { try { await navigator.clipboard.writeText(venueCopyText(venue)); setCopied('Venue details copied.'); setCopyError(false); } catch { setCopied(''); setCopyError(true); } };
  return <Box sx={{ mt: 3 }} data-match-venue>
    <GlassCard title="Match venue">
      <Typography variant="h6">{venue?.name || match.venue || 'Venue to be confirmed'}</Typography>
      {venue?.area && <Typography color="text.secondary">{venue.area}</Typography>}
      {venue?.entrance_notes && <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{venue.entrance_notes}</Typography>}
      {result.loading && <Typography role="status">Loading saved venue…</Typography>}
      {result.error && <Alert severity="warning" action={<Button onClick={() => setRetry(x => x+1)}>Retry venue</Button>} sx={{ mt: 1 }}>{result.error}</Alert>}
      {venueReady(venue) && links ? <>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
          <Button variant="contained" component="a" href={links.directions} target="_blank" rel="noopener noreferrer">Get directions</Button>
          <Button variant="outlined" onClick={() => setMapLoaded(x => !x)}>{mapLoaded ? 'Hide venue map' : 'Load venue map'}</Button>
          <Button onClick={copy}>Copy venue details</Button>
          <Button component="a" href={links.map} target="_blank" rel="noopener noreferrer">Open larger map</Button>
        </Box>
        <Typography variant="caption" display="block" sx={{ mt: 1 }}>Directions open Google Maps. Loading the map contacts OpenStreetMap. Your maps service handles your starting point and location permission; the league does not request your location.</Typography>
        {mapLoaded && <Box sx={{ mt: 2 }}><Box component="iframe" key={`${venue.id}:${venue.revision}:${venue.latitude}:${venue.longitude}`} title={`Map of ${venue.name}`} src={links.embed} loading="lazy" referrerPolicy="no-referrer" sx={{ width: '100%', height: { xs: 280, sm: 350 }, border: 0, borderRadius: 2 }} /><Typography variant="caption">Map © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>. If the map is blank or unavailable, use the directions or larger-map link. No live traffic or arrival time is supplied here.</Typography></Box>}
        {copied && <Typography role="status" sx={{ mt: 1 }}>{copied}</Typography>}
        {copyError && <Alert severity="info" sx={{ mt: 1 }}>Copy is unavailable. You can select these details manually:<Typography component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 13 }}>{venueCopyText(venue)}</Typography></Alert>}
      </> : !result.loading && !result.error && <Typography sx={{ mt: 1 }} color="text.secondary">{match.venue || venue ? 'Exact venue pin to be confirmed. Directions will appear after the admin confirms and links a saved location.' : 'Venue to be confirmed. No directions are available yet.'}</Typography>}
    </GlassCard>
    <Box sx={{ mt: 2 }} data-transport-slot><GlassCard title="Transport options"><Chip label="Coming later" size="small" sx={{ mb: 1 }} /><Typography color="text.secondary">This space is reserved for verified transport providers. No service availability, fares, booking or payment is connected yet.</Typography></GlassCard></Box>
  </Box>;
}
