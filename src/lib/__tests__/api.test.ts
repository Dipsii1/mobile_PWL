import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { ApiError, request } from '@/lib/api';

function mockFetch(status: number, body: unknown) {
  globalThis.fetch = jest.fn(async () => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  })) as unknown as typeof fetch;
}

describe('request', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('mengembalikan data saat sukses', async () => {
    mockFetch(200, { success: true, data: { id: 1 } });
    await expect(request('/x')).resolves.toEqual({ id: 1 });
  });

  it('204 tanpa body mengembalikan undefined', async () => {
    mockFetch(204, null);
    await expect(request('/x')).resolves.toBeUndefined();
  });

  it('401 melempar ApiError dengan status 401 (dipakai withAuth untuk refresh)', async () => {
    mockFetch(401, { success: false, code: 'UNAUTHORIZED', message: 'Token kedaluwarsa' });
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHORIZED', message: 'Token kedaluwarsa' });
  });

  it('errors per field jadi fieldErrors, pesan pertama per field menang', async () => {
    mockFetch(422, {
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Data tidak valid',
      errors: [
        { field: 'email', message: 'Email wajib diisi' },
        { field: 'email', message: 'Email tidak valid' },
        { field: 'password', message: 'Minimal 8 karakter' },
      ],
    });
    const error = (await request('/x').catch((e: unknown) => e)) as ApiError;
    expect(error.fieldErrors).toEqual({ email: 'Email wajib diisi', password: 'Minimal 8 karakter' });
  });

  it('gagal terhubung jadi NETWORK_ERROR', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(request('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
