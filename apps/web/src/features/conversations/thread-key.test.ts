import { decodeThreadKey, encodeThreadKey } from './thread-key';

const LINE_ID = '3e1f0a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';
const PHONE = '5492944216586';

// Thread key - {lineId}:{phone} base64url so the raw phone never appears in URLs or logs.
describe('thread key', () => {
  it('round-trips line id and phone', () => {
    expect(decodeThreadKey(encodeThreadKey({ lineId: LINE_ID, phone: PHONE }))).toEqual({ lineId: LINE_ID, phone: PHONE });
  });

  it('is URL-safe and does not contain the phone digits', () => {
    const key = encodeThreadKey({ lineId: LINE_ID, phone: PHONE });
    expect(key).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(key).not.toContain(PHONE);
    expect(key).not.toContain('2944216586');
  });

  it.each([
    ['garbage', 'not base64 !!'],
    ['missing separator', Buffer.from(`${LINE_ID}${PHONE}`).toString('base64url')],
    ['non-uuid line', Buffer.from(`line-1:${PHONE}`).toString('base64url')],
    ['non-digit phone', Buffer.from(`${LINE_ID}:+54 9 294`).toString('base64url')],
    ['empty phone', Buffer.from(`${LINE_ID}:`).toString('base64url')],
    ['extra segment', Buffer.from(`${LINE_ID}:${PHONE}:x`).toString('base64url')],
    ['empty', ''],
  ])('rejects %s', (_label, key) => {
    expect(decodeThreadKey(key)).toBeNull();
  });
});
