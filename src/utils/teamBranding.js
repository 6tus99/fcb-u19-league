import supabase from '../lib/supabase';
export const TEAM_IMAGE_BUCKET = 'team-branding';
export const TEAM_BIO_LIMIT = 500;
export function canEditTeamProfile(profile, teamId) {
  return Boolean(profile?.id && teamId && (profile.role === 'admin' || (profile.role === 'manager' && profile.team_id === teamId)));
}
export function teamImageUrl(path) {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/(logo|cover)-[0-9a-f-]{36}\.(webp|png|jpg)$/.test(path || '')) return undefined;
  return supabase.storage.from(TEAM_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
export function validateTeamImage(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image. SVG and animated formats are not supported.');
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose an image smaller than 10 MB.');
}
export async function prepareTeamImage(file, kind) {
  validateTeamImage(file);
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('This image could not be opened. Try another JPG, PNG or WebP.')); img.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40000000) throw new Error('This image is too large to process. Resize it and try again.');
    const max = kind === 'logo' ? 1024 : 2048;
    const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d'); if (!context) throw new Error('Image processing is unavailable in this browser.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error('The processed image is too large. Resize it and try again.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
