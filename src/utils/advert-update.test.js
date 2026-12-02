import { parseAdverts, validateAdvert, validateAdvertImage, isHttpUrl, ADVERT_IMAGE_MAX_BYTES } from './adverts';
const advert = { id: 'a', title: 'Sponsor', alt: 'Salon poster', url: 'https://example.com/a.jpg', link: '', enabled: true };
const rows = (list) => [{ key: 'adverts', value: JSON.stringify(list) }];
test('multiple adverts preserve order and disabled state without a count cap', () => {
  const result = parseAdverts(rows(Array.from({ length: 100 }, (_, i) => ({ ...advert, id: String(i), order: 99-i, enabled: i !== 2 }))));
  expect(result).toHaveLength(100);
  expect(result[0].id).toBe('99');
  expect(result.find((a) => a.id === '2').enabled).toBe(false);
});
test('legacy banner survives migration and malformed JSON', () => {
  const legacy = [{ key: 'ad_banner_url', value: advert.url }];
  expect(parseAdverts(legacy)[0].id).toBe('legacy-ad-banner');
  expect(parseAdverts([...legacy, { key: 'adverts', value: '{broken' }])[0].url).toBe(advert.url);
  expect(parseAdverts([...legacy, ...rows([])])).toEqual([]);
});
test('unsafe URLs are rejected and duplicate ids are made unique', () => {
  expect(isHttpUrl('javascript:alert(1)')).toBe(false);
  expect(isHttpUrl('https://user:password@example.com')).toBe(false);
  expect(parseAdverts(rows([{ ...advert, url: 'data:text/html,bad' }]))).toEqual([]);
  const result = parseAdverts(rows([advert, advert]));
  expect(new Set(result.map((a) => a.id)).size).toBe(2);
});
test('null settings and incomplete adverts never crash validation', () => {
  expect(parseAdverts(null)).toEqual([]);
  expect(validateAdvert(null)).toBeTruthy();
  expect(validateAdvert(advert)).toBe('');
  expect(validateAdvert({ ...advert, link: 'javascript:bad' })).toBeTruthy();
});
test('upload type, nonempty content and size are validated', () => {
  expect(validateAdvertImage({ type: 'image/jpeg', size: 123 })).toBe('');
  expect(validateAdvertImage({ type: 'image/svg+xml', size: 123 })).toBeTruthy();
  expect(validateAdvertImage({ type: 'image/jpeg', size: 0 })).toBeTruthy();
  expect(validateAdvertImage({ type: 'image/jpeg', size: ADVERT_IMAGE_MAX_BYTES + 1 })).toBeTruthy();
});
