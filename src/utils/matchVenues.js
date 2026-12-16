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
