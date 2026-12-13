import { describe, expect, it } from '@jest/globals';
import { getWeekendBounds } from '@/lib/event';
import { calculateTotals, maxQty, parseSelection } from '@/lib/order';
import type { BackendTicketType } from '@/types/event.types';

const ticket = (patch: Partial<BackendTicketType>): BackendTicketType => ({
  id: 1, public_id: 'x', name: 'VIP', price: 100_000, quota: 10, sold: 0, status: 'active', ...patch,
});

describe('calculateTotals', () => {
  it('sama dengan backend: subtotal + biaya layanan, tanpa PPN', () => {
    expect(calculateTotals(100_000)).toEqual({ subtotal: 100_000, serviceFee: 2500, total: 102_500 });
  });
});

describe('maxQty', () => {
  it('dibatasi max_purchase, sisa kuota, dan status', () => {
    expect(maxQty(ticket({ max_purchase: 4 }))).toBe(4);
    expect(maxQty(ticket({ quota: 10, sold: 8 }))).toBe(2);
    expect(maxQty(ticket({ sold: 12 }))).toBe(0);
    expect(maxQty(ticket({ status: 'inactive' }))).toBe(0);
  });
});

describe('getWeekendBounds', () => {
  it('Jumat malam WIB mengarah ke Sabtu 00:00 sampai Senin 00:00 WIB', () => {
    // Jumat 11 Des 2026 23:30 WIB = 16:30 UTC
    const { start, end } = getWeekendBounds(Date.UTC(2026, 11, 11, 16, 30));
    expect(new Date(start).toISOString()).toBe('2026-12-11T17:00:00.000Z');
    expect(new Date(end).toISOString()).toBe('2026-12-13T17:00:00.000Z');
  });
});

describe('parseSelection', () => {
  const seat = { id: '10', label: 'A1', ticketTypeId: '2' };

  it('menerima tiket berdiri dan kursi yang lengkap', () => {
    const raw = JSON.stringify({ quantities: { '5': 2 }, seatMapId: '3', seats: [seat] });
    expect(parseSelection(raw)).toEqual({ quantities: { '5': 2 }, seatMapId: '3', seats: [seat] });
  });

  it('menolak isi kosong, rusak, atau tidak sesuai bentuk', () => {
    expect(parseSelection(undefined)).toBeNull();
    expect(parseSelection('bukan json')).toBeNull();
    expect(parseSelection('null')).toBeNull();
    expect(parseSelection(JSON.stringify({ quantities: {}, seats: [] }))).toBeNull();
    expect(parseSelection(JSON.stringify({ quantities: { '5': 0 } }))).toBeNull();
    expect(parseSelection(JSON.stringify({ quantities: { '5': 1.5 } }))).toBeNull();
    // Kursi tanpa denah tidak bisa ditahan backend.
    expect(parseSelection(JSON.stringify({ seats: [seat] }))).toBeNull();
    expect(parseSelection(JSON.stringify({ seatMapId: '3', seats: [{ id: 10, label: 'A1', ticketTypeId: '2' }] }))).toBeNull();
  });
});
