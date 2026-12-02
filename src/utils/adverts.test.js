import { parseAdverts, validateAdvert, validateAdvertImage } from './adverts';

describe('parseAdverts', () => {
  test('preserves multiple adverts in configured order, including disabled entries', () => {
    const adverts = parseAdverts([{
      key: 'adverts',
      value: JSON.stringify([
        { id: 'later', url: 'https://cdn.example/later.png', title: 'Later', alt: 'Later ad', order: 2 },
        { id: 'off', url: 'https://cdn.example/off.png', title: 'Disabled', alt: 'Disabled ad', enabled: false, order: 1 },
        { id: 'first', url: 'https://cdn.example/first.png', title: 'First', alt: 'First ad', order: 0 },
      ]),
    }]);

    expect(adverts.map(({ id }) => id)).toEqual(['first', 'off', 'later']);
    expect(adverts[1].enabled).toBe(false);
  });

  test('adapts the legacy banner and keeps it when the new setting is malformed', () => {
    const legacy = [
      { key: 'ad_banner_url', value: 'https://cdn.example/legacy.png' },
      { key: 'ad_banner_link', value: 'https://example.com' },
    ];

    expect(parseAdverts(legacy)).toEqual([{
      id: 'legacy-ad-banner',
      url: 'https://cdn.example/legacy.png',
      title: 'Sponsor',
      alt: 'Sponsor advertisement',
      link: 'https://example.com',
      enabled: true,
      order: 0,
    }]);
    expect(parseAdverts([...legacy, { key: 'adverts', value: '{broken' }])).toHaveLength(1);
    expect(parseAdverts([...legacy, { key: 'adverts', value: '[]' }])).toEqual([]);
  });
});

describe('advert validation', () => {
  test('requires title, accessible description and safe destination URLs', () => {
    expect(validateAdvert({ title: '', alt: 'Poster', url: 'https://cdn.example/a.png', link: '' })).toBe('Enter an advert title.');
    expect(validateAdvert({ title: 'Poster', alt: '', url: 'https://cdn.example/a.png', link: '' })).toBe('Enter an accessible image description.');
    expect(validateAdvert({ title: 'Poster', alt: 'Poster', url: 'javascript:alert(1)', link: '' })).toMatch(/image must have a valid/);
    expect(validateAdvert({ title: 'Poster', alt: 'Poster', url: 'https://cdn.example/a.png', link: 'javascript:alert(1)' })).toMatch(/links must use/);
    expect(validateAdvert({ title: 'Poster', alt: 'Poster', url: 'https://cdn.example/a.png', link: 'https://example.com' })).toBe('');
  });

  test('allows supported image types within the size limit', () => {
    expect(validateAdvertImage({ type: 'image/png', size: 1024 })).toBe('');
    expect(validateAdvertImage({ type: 'image/gif', size: 1024 })).toMatch(/PNG, JPEG or WebP/);
    expect(validateAdvertImage({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 })).toMatch(/10MB or smaller/);
  });
});
