import type { BackendTicketType } from '@/types/event.types';

// Sama dengan Backend_UKK — src/modules/cart/cart.service.ts (calculateTotals, tanpa voucher, tanpa PPN).
export const SERVICE_FEE = 2500;

export function calculateTotals(subtotal: number) {
  return { subtotal, serviceFee: SERVICE_FEE, total: subtotal + SERVICE_FEE };
}

// Batas beli per tiket: max_purchase backend (default 5) dan sisa kuota.
export const maxQty = (ticket: BackendTicketType) =>
  ticket.status === 'active' ? Math.max(0, Math.min(ticket.max_purchase ?? 5, ticket.quota - ticket.sold)) : 0;
