import { request } from '@/lib/api';
import type { Cart, CartItem, Order, PaymentResult, PaymentStatus } from '@/types/order.types';

export type BuyInput = {
  /** Jumlah per jenis tiket tanpa kursi. */
  quantities: Record<string, number>;
  seatMapId?: string;
  seatIds: string[];
};

// Endpoint mengikuti Backend_UKK: /cart, /seat-maps dan /payments (khusus buyer).
export const OrderService = {
  getCart: (token: string) => request<Cart>('/cart', { token }),

  setItem: (token: string, ticketTypeId: string | number, quantity: number) =>
    request<unknown>('/cart/items', { method: 'PUT', body: { ticket_type_id: String(ticketTypeId), quantity }, token }),

  removeItem: (token: string, ticketTypeId: string | number) =>
    request<null>(`/cart/items/${encodeURIComponent(ticketTypeId)}`, { method: 'DELETE', token }),

  // Tahan kursi 5 menit; backend langsung menambahkannya ke keranjang.
  reserveSeats: (token: string, seatMapId: string, seatIds: string[]) =>
    request<unknown>(`/seat-maps/${encodeURIComponent(seatMapId)}/reservations`, { method: 'POST', body: { seat_ids: seatIds }, token }),

  checkout: (token: string) => request<Order>('/cart/checkout', { method: 'POST', body: {}, token }),

  pay: (token: string, orderId: string | number) =>
    request<PaymentResult>(`/payments/${encodeURIComponent(orderId)}`, { method: 'POST', token }),

  // Minta backend menanyakan status ke Midtrans; dipanggil setelah browser Snap ditutup agar tidak menunggu notifikasi.
  syncPayment: (token: string, orderId: string | number) =>
    request<PaymentStatus>(`/payments/${encodeURIComponent(orderId)}/sync`, { method: 'POST', token }),

  // Checkout membawa seluruh isi keranjang, jadi keranjang dikosongkan dulu lalu diisi sesuai pilihan di layar.
  // Pembayaran sengaja tidak di sini: bila diulang (mis. token di-refresh) tidak boleh membuat order kedua.
  // `items`: isi keranjang yang sudah diambil pemanggil; diambil ulang bila tidak ada (mis. saat diulang setelah refresh token).
  async prepareAndCheckout(token: string, { quantities, seatMapId, seatIds }: BuyInput, items?: CartItem[]) {
    for (const item of items ?? (await OrderService.getCart(token)).items) await OrderService.removeItem(token, item.ticket_type_id);
    // Kursi dulu: hold kursi menambah jumlah item, sedangkan PUT /cart/items menimpanya.
    if (seatMapId && seatIds.length) await OrderService.reserveSeats(token, seatMapId, seatIds);
    for (const [ticketTypeId, quantity] of Object.entries(quantities)) {
      if (quantity > 0) await OrderService.setItem(token, ticketTypeId, quantity);
    }
    return OrderService.checkout(token);
  },
};
