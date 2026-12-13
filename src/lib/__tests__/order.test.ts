import { describe, expect, it } from '@jest/globals';
import { getWeekendBounds } from '@/lib/event';
import { calculateTotals, canResumePayment, groupActiveTickets, isActiveTicket, maxQty, parseSelection } from '@/lib/order';
import type { BackendTicketType } from '@/types/event.types';
import type { MyOrder, MyTicket } from '@/types/order.types';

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

describe('tiket aktif & lanjut bayar', () => {
  const now = Date.UTC(2026, 11, 13, 10);
  const later = new Date(now + 3_600_000).toISOString();
  const earlier = new Date(now - 3_600_000).toISOString();

  it('isActiveTicket: belum dipakai dan acara belum selesai', () => {
    const ticket = (status: MyTicket['status'], end_at: string) => ({ status, event: { end_at } }) as MyTicket;
    expect(isActiveTicket(ticket('UNUSED', later), now)).toBe(true);
    expect(isActiveTicket(ticket('UNUSED', earlier), now)).toBe(false);
    expect(isActiveTicket(ticket('USED', later), now)).toBe(false);
  });

  it('canResumePayment: pending, sudah ada transaksi, dan belum kedaluwarsa', () => {
    const payment = { method: 'bca_va', status: 'pending', va_number: '1', qr_url: null, deeplink_url: null } as const;
    const order = (patch: Partial<MyOrder>) => ({ status: 'pending', payment, expired_at: later, ...patch }) as MyOrder;
    expect(canResumePayment(order({}), now)).toBe(true);
    expect(canResumePayment(order({ expired_at: earlier }), now)).toBe(false);
    expect(canResumePayment(order({ payment: null }), now)).toBe(false);
    expect(canResumePayment(order({ status: 'paid' }), now)).toBe(false);
  });
});

describe('groupActiveTickets', () => {
  it('menggabungkan tiket aktif per order dan acara, melewati yang tidak aktif', () => {
    const now = Date.UTC(2026, 11, 13);
    const end_at = new Date(now + 86_400_000).toISOString();
    const ticket = (id: string, orderId: string, status: MyTicket['status'] = 'UNUSED') =>
      ({ id, status, order: { id: orderId }, event: { id: 'e1', end_at } }) as MyTicket;

    const groups = groupActiveTickets([ticket('1', 'o1'), ticket('2', 'o2'), ticket('3', 'o1'), ticket('4', 'o1', 'USED')], now);

    expect(groups.map((group) => [group.key, group.tickets.map((item) => item.id)])).toEqual([
      ['o1:e1', ['1', '3']],
      ['o2:e1', ['2']],
    ]);
  });
});
