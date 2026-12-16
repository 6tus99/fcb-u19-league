export function coordinatesValid(lat, lon) {
  return typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 && typeof lon === 'number' && Number.isFinite(lon) && lon >= -180 && lon <= 180;
}
export const venueReady = v => Boolean(v?.confirmed && coordinatesValid(v.latitude, v.longitude));
export function venuePayload(form) {
  const name = String(form.name || '').trim(), area = String(form.area || '').trim(), entrance_notes = String(form.entrance_notes || '').trim();
  if (name.length < 2 || name.length > 120) throw new Error('Venue name must have 2–120 characters.');
  if (area.length > 160 || entrance_notes.length > 500) throw new Error('Area is limited to 160 characters and entrance notes to 500.');
  const latEmpty = String(form.latitude ?? '').trim() === '', lonEmpty = String(form.longitude ?? '').trim() === '';
  let latitude = null, longitude = null;
  if (!latEmpty || !lonEmpty) { latitude = Number(form.latitude); longitude = Number(form.longitude); if (latEmpty || lonEmpty || !coordinatesValid(latitude, longitude)) throw new Error('Enter both valid coordinates: latitude −90 to 90, longitude −180 to 180.'); }
  if (form.confirmed && latitude === null) throw new Error('A confirmed venue requires both coordinates.');
  return { name, area, entrance_notes, latitude, longitude, confirmed: Boolean(form.confirmed) };
}
export function venueLinks(v) {
  if (!venueReady(v)) return null;
  const { latitude: lat, longitude: lon } = v;
  const delta = .009;
  const bbox = [Math.max(-180, lon-delta), Math.max(-90, lat-delta), Math.min(180, lon+delta), Math.min(90, lat+delta)].join(',');
  return {
    directions: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}`,
    map: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`,
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lon}`)}`,
  };
}
export function venueCopyText(v) { return [v.name, v.area, `Map pin: ${v.latitude}, ${v.longitude}`, v.entrance_notes, venueLinks(v)?.map].filter(Boolean).join('\n'); }

// External search only; no geocoder, API key, device location or automatic lookup.
export function venueSearchLinks(name, area = '') {
  const query = [String(name || '').trim(), String(area || '').trim(), 'Malawi'].filter(Boolean).join(', ');
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    apple: `https://maps.apple.com/?q=${encodeURIComponent(query)}`,
  };
}
const DECIMAL = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
function coordinatePair(value) {
  const match = String(value || '').trim().match(new RegExp(`^\\(?\\s*(${DECIMAL})\\s*(?:,\\s*|\\s+)(${DECIMAL})\\s*\\)?$`));
  if (!match) return null;
  const latitude = Number(match[1]), longitude = Number(match[2]);
  if (!coordinatesValid(latitude, longitude)) throw new Error('This location is outside valid map coordinates. Copy the ground’s pin again.');
  return { latitude, longitude };
}
export function parseVenueLocation(input) {
  const text = String(input || '').trim().replace(/\u2212/g, '-');
  if (!text) throw new Error('Paste the ground’s coordinates or a supported full map link first.');
  if (text.length > 4096) throw new Error('That location is too long. Copy just the coordinates or the full place link.');
  const direct = coordinatePair(text);
  if (direct) return direct;
  let url;
  try { url = new URL(text); } catch { throw new Error('Use decimal coordinates, for example -15.799068, 35.0346369, or a supported full map link.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) throw new Error('Use a normal Google Maps, Apple Maps or OpenStreetMap link, without account details.');
  const host = url.hostname.toLowerCase();
  if (['maps.app.goo.gl', 'goo.gl'].includes(host)) throw new Error('This is a shortened share link. Open it in maps, then copy the place’s coordinates. Short links cannot be resolved here.');
  const googleHosts = ['google.com','www.google.com','maps.google.com','google.co.mw','www.google.co.mw','maps.google.co.mw','google.co.uk','www.google.co.uk'];
  if (googleHosts.includes(host) && (/^\/maps(?:\/|$)/.test(url.pathname) || host.startsWith('maps.'))) {
    for (const key of ['destination', 'query', 'q']) { const pair = coordinatePair(url.searchParams.get(key)); if (pair) return pair; }
    let decoded;
    try { decoded = decodeURIComponent(url.pathname + url.search); } catch { throw new Error('This map link is incomplete. Copy the coordinates instead.'); }
    const matches = [...decoded.matchAll(new RegExp(`!3d(${DECIMAL})!4d(${DECIMAL})`, 'g'))];
    const pairs = [...new Set(matches.map(m => `${m[1]},${m[2]}`))];
    if (pairs.length === 1) return coordinatePair(pairs[0]);
    throw new Error('This Google Maps link does not contain one clear destination pin. Coordinates after @ can be the view centre, not the ground. Right-click or long-press the actual ground and copy its coordinates.');
  }
  if (host === 'maps.apple.com') {
    for (const key of ['daddr', 'q']) { const pair = coordinatePair(url.searchParams.get(key)); if (pair) return pair; }
    // ll alone may describe a viewport. Require Apple's labelled-place q as well.
    if (url.searchParams.get('q')?.trim()) { const pair = coordinatePair(url.searchParams.get('ll')); if (pair) return pair; }
    throw new Error('This Apple Maps link has no clear place pin. Copy a full place link containing coordinates, or paste the ground’s decimal coordinates.');
  }
  if (['openstreetmap.org','www.openstreetmap.org'].includes(host)) {
    const lat = url.searchParams.get('mlat'), lon = url.searchParams.get('mlon');
    if (lat !== null && lon !== null) { const pair = coordinatePair(`${lat},${lon}`); if (pair) return pair; }
    throw new Error('Use an OpenStreetMap link with a marker (mlat and mlon), or copy the ground’s coordinates. A map-centre link is not a confirmed pin.');
  }
  throw new Error('This link is not supported. Paste decimal coordinates, or a full Google Maps, Apple Maps or OpenStreetMap place link.');
}
