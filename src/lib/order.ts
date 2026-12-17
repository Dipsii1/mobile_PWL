import type { ImageSourcePropType } from 'react-native';

import type { BackendTicketType } from '@/types/event.types';
import type { MyOrder, MyTicket, PaymentMethod } from '@/types/order.types';

// Biaya dasar mengikuti Backend_UKK — src/modules/cart/cart.service.ts; voucher dihitung final oleh backend.
export const SERVICE_FEE = 2500;

export function calculateTotals(subtotal: number) {
  return { subtotal, serviceFee: SERVICE_FEE, total: subtotal + SERVICE_FEE };
}

// Batas beli per tiket: max_purchase backend (default 5) dan sisa kuota.
export const maxQty = (ticket: BackendTicketType) =>
  ticket.status === 'active' ? Math.max(0, Math.min(ticket.max_purchase ?? 5, ticket.quota - ticket.sold)) : 0;

// Urutan & nilai mengikuti PAYMENT_METHODS di Backend_UKK — src/utils/midtrans.ts. Logo: assets/images/payments.
export const PAYMENT_METHODS: { value: PaymentMethod; label: string; hint: string; logo: ImageSourcePropType }[] = [
  { value: 'qris', label: 'QRIS', hint: 'Scan pakai e-wallet atau m-banking apa pun', logo: require('../../assets/images/payments/qris.png') },
  { value: 'gopay', label: 'GoPay', hint: 'Langsung bayar di aplikasi Gojek', logo: require('../../assets/images/payments/gopay.png') },
  { value: 'bca_va', label: 'BCA Virtual Account', hint: 'm-BCA, KlikBCA, atau ATM BCA', logo: require('../../assets/images/payments/bca.png') },
  { value: 'bni_va', label: 'BNI Virtual Account', hint: 'BNI Mobile, ATM, atau bank lain', logo: require('../../assets/images/payments/bni.png') },
  { value: 'bri_va', label: 'BRI Virtual Account', hint: 'BRImo, ATM, atau bank lain', logo: require('../../assets/images/payments/bri.png') },
  {
    value: 'permata_va',
    label: 'Permata Virtual Account',
    hint: 'PermataMobile X, ATM, atau bank lain',
    logo: require('../../assets/images/payments/permata.png'),
  },
];

// Pilihan tiket dari layar checkout, dikirim ke layar pembayaran lewat parameter rute.
export type Selection = {
  quantities: Record<string, number>;
  seatMapId?: string;
  seats: { id: string; label: string; ticketTypeId: string }[];
};

// Parameter rute bisa diubah dari luar (deep link): tolak isi yang tidak sesuai bentuknya.
export function parseSelection(raw: string | undefined): Selection | null {
  try {
    const value = JSON.parse(raw ?? '') as Partial<Selection>;
    const quantities = value.quantities ?? {};
    const seats = value.seats ?? [];
    const validQty = Object.values(quantities).every((qty) => Number.isInteger(qty) && qty > 0);
    const validSeats =
      Array.isArray(seats) &&
      seats.every((seat) => [seat?.id, seat?.label, seat?.ticketTypeId].every((field) => typeof field === 'string'));
    const seatMapId = typeof value.seatMapId === 'string' ? value.seatMapId : undefined;
    if (!validQty || !validSeats || (seats.length && !seatMapId)) return null;
    if (!seats.length && !Object.keys(quantities).length) return null;
    return { quantities, seatMapId, seats };
  } catch {
    return null;
  }
}

// Tiket aktif: belum dipakai dan acaranya belum selesai.
export const isActiveTicket = (ticket: MyTicket, now: number) =>
  ticket.status === 'UNUSED' && Date.parse(ticket.event.end_at) >= now;

// Bisa lanjut bayar: masih pending, transaksi Midtrans sudah ada, dan belum lewat batas waktu.
export const canResumePayment = (order: MyOrder, now: number) =>
  order.status === 'pending' &&
  !!order.payment?.method &&
  (!order.expired_at || Date.parse(order.expired_at) > now);

// Tiket aktif dikelompokkan per order + acara, urutan mengikuti daftar dari backend (terbaru dulu).
export function groupActiveTickets(tickets: MyTicket[], now: number) {
  const groups = new Map<string, { key: string; event: MyTicket['event']; tickets: MyTicket[] }>();
  for (const ticket of tickets) {
    if (!isActiveTicket(ticket, now)) continue;
    const key = `${ticket.order.id}:${ticket.event.id}`;
    const group = groups.get(key) ?? { key, event: ticket.event, tickets: [] };
    group.tickets.push(ticket);
    groups.set(key, group);
  }
  return [...groups.values()];
}
