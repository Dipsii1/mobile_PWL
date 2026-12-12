import { describe, expect, it } from '@jest/globals';

import { inputToIso, isoToInput, maskDate, PHONE_PATTERN } from '@/lib/profile';

describe('tanggal lahir', () => {
  it('maskDate menyisipkan garis miring dan memotong di 8 digit', () => {
    expect(maskDate('1003')).toBe('10/03');
    expect(maskDate('100320051')).toBe('10/03/2005');
  });

  it('inputToIso menolak tanggal yang tidak ada, terlalu lama, atau di masa depan', () => {
    expect(inputToIso('10/03/2005')).toBe('2005-03-10');
    expect(inputToIso('31/02/2000')).toBeNull();
    expect(inputToIso('01/01/1899')).toBeNull();
    const tomorrow = new Date(Date.now() + 86_400_000);
    expect(inputToIso(isoToInput(tomorrow.toISOString()))).toBeNull();
    expect(inputToIso('10/03')).toBeNull();
  });

  it('isoToInput membaca tanggal UTC tanpa geser hari', () => {
    expect(isoToInput('2005-03-10T00:00:00.000Z')).toBe('10/03/2005');
  });
});

describe('PHONE_PATTERN', () => {
  it('menerima 08…, 628… dan +628…, menolak nomor non-seluler', () => {
    expect(PHONE_PATTERN.test('081234567890')).toBe(true);
    expect(PHONE_PATTERN.test('6281234567')).toBe(true);
    expect(PHONE_PATTERN.test('+6281234567')).toBe(true);
    expect(PHONE_PATTERN.test('0212345678')).toBe(false);
    expect(PHONE_PATTERN.test('0812')).toBe(false);
  });
});
