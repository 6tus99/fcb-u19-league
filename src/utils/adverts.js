export const ADVERTS_SETTING_KEY = 'adverts';
export const ADVERT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const ADVERT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function isHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function parseAdverts(rows = []) {
  const settings = new Map((Array.isArray(rows) ? rows : [])
    .filter((row) => row && typeof row.key === 'string')
    .map(({ key, value }) => [key, value]));
  if (settings.has(ADVERTS_SETTING_KEY)) {
    try {
      const parsed = JSON.parse(settings.get(ADVERTS_SETTING_KEY) || '[]');
      if (Array.isArray(parsed)) {
        const usedIds = new Set();
        return parsed
          .filter((advert) => advert && typeof advert === 'object' && isHttpUrl(advert.url))
          .map((advert, index) => {
            const baseId = String(advert.id || `advert-${index}`);
            let id = baseId;
            let suffix = 0;
            while (usedIds.has(id)) id = `${baseId}-${index}-${++suffix}`;
            usedIds.add(id);
            const title = String(advert.title || '').trim();
            return {
              id,
              url: advert.url.trim(),
              title,
              alt: String(advert.alt || title || 'Advertisement').trim(),
              link: isHttpUrl(advert.link) ? advert.link.trim() : '',
              enabled: advert.enabled !== false,
              order: advert.order != null && advert.order !== '' && Number.isFinite(Number(advert.order)) ? Number(advert.order) : index,
            };
          })
          .sort((a, b) => a.order - b.order);
      }
    } catch {
      // A malformed new setting falls back to the previous single banner.
    }
  }

  const legacyUrl = settings.get('ad_banner_url');
  if (!isHttpUrl(legacyUrl)) return [];
  const legacyLink = settings.get('ad_banner_link');
  return [{
    id: 'legacy-ad-banner',
    url: legacyUrl.trim(),
    title: 'Sponsor',
    alt: 'Sponsor advertisement',
    link: isHttpUrl(legacyLink) ? legacyLink.trim() : '',
    enabled: true,
    order: 0,
  }];
}

export function validateAdvert(advert) {
  if (!advert || typeof advert.title !== 'string' || !advert.title.trim()) return 'Enter an advert title.';
  if (typeof advert.alt !== 'string' || !advert.alt.trim()) return 'Enter an accessible image description.';
  if (!isHttpUrl(advert.url)) return 'Each advert image must have a valid HTTP or HTTPS URL.';
  if (advert.link != null && (typeof advert.link !== 'string' || (advert.link.trim() && !isHttpUrl(advert.link)))) return 'Advert links must use a valid HTTP or HTTPS URL.';
  return '';
}

export function validateAdvertImage(file) {
  if (!file) return 'Choose an advert image to upload.';
  if (!ADVERT_IMAGE_TYPES.includes(file.type)) return 'Advert images must be PNG, JPEG or WebP.';
  if (!Number.isFinite(file.size) || file.size <= 0) return 'Choose a non-empty advert image.';
  if (file.size > ADVERT_IMAGE_MAX_BYTES) return 'Advert images must be 10MB or smaller.';
  return '';
}
