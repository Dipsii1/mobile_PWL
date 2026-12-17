import { request } from '@/lib/api';
import type {
  Cart,
  CartItem,
  ListResult,
  MyOrder,
  MyTicket,
  Order,
  PaymentMethod,
  PaymentResult,
  PaymentStatus,
} from '@/types/order.types';

export type BuyInput = {
  /** Jumlah per jenis tiket tanpa kursi. */
  quantities: Record<string, number>;
  seatMapId?: string;
  seatIds: string[];
};

// Endpoint mengikuti Backend_UKK: /cart, /seat-maps, /payments dan /me (khusus buyer).
let lastRelease: Promise<unknown> = Promise.resolve();

export const OrderService = {
  getCart: (token: string) => request<Cart>('/cart', { token }),

  // Riwayat order (semua status) dan e-ticket dari order lunas, milik pembeli sendiri.
  getMyOrders: (token: string, page = 1, limit = 20) => request<ListResult<MyOrder>>('/me/orders?page=' + page + '&limit=' + limit, { token }),
  async getMyOrder(token: string, orderId: string): Promise<MyOrder | null> {
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages) {
      const result = await request<ListResult<MyOrder>>(`/me/orders?page=${page}&limit=100`, { token });
      const order = result.data.find((item) => item.id === orderId);
      if (order) return order;
      totalPages = result.totalPages;
      page += 1;
    }
    return null;
  },
  getMyTickets: (token: string, page = 1, limit = 50) => request<ListResult<MyTicket>>('/me/tickets?page=' + page + '&limit=' + limit, { token }),
  getMyTicket: (token: string, ticketId: string) => request<MyTicket>(`/me/tickets/${encodeURIComponent(ticketId)}`, { token }),

  setItem: (token: string, ticketTypeId: string | number, quantity: number) =>
    request<{ cart: Cart; lock_expires_at: string }>('/cart/items', {
      method: 'PUT', body: { ticket_type_id: String(ticketTypeId), quantity }, token,
    }),

  removeItem: (token: string, ticketTypeId: string | number) =>
    request<null>(`/cart/items/${encodeURIComponent(ticketTypeId)}`, { method: 'DELETE', token }),

  // Tahan kursi 5 menit; backend langsung menambahkannya ke keranjang.
  reserveSeats: (token: string, seatMapId: string, seatIds: string[]) =>
    request<{ seat_ids: string[]; expires_at: string }>(
      `/seat-maps/${encodeURIComponent(seatMapId)}/reservations`,
      { method: 'POST', body: { seat_ids: seatIds }, token },
    ),

  checkout: (token: string, voucherCode?: string) =>
    request<Order>('/cart/checkout', {
      method: 'POST',
      body: voucherCode?.trim() ? { voucher_code: voucherCode.trim().toUpperCase() } : {},
      token,
    }),

  // Bila transaksi pending sudah ada, backend mengembalikan transaksi yang sama (metode tidak bisa diganti).
  pay: (token: string, orderId: string | number, method: PaymentMethod) =>
    request<PaymentResult>(`/payments/${encodeURIComponent(orderId)}`, { method: 'POST', body: { method }, token }),

  // Minta backend menanyakan status ke Midtrans, mis. setelah pembeli menekan "Saya sudah bayar".
  syncPayment: (token: string, orderId: string | number) =>
    request<PaymentStatus>(`/payments/${encodeURIComponent(orderId)}/sync`, { method: 'POST', token }),

  // Checkout membawa seluruh isi keranjang, jadi keranjang dikosongkan dulu lalu diisi sesuai pilihan di layar.
  // Dipanggil saat menekan Lanjut: kursi ditahan 5 menit & kuota tiket dikunci, belum ada order.
  // `items`: isi keranjang yang sudah diambil pemanggil; diambil ulang bila tidak ada (mis. saat diulang setelah refresh token).
  async prepareCart(token: string, { quantities, seatMapId, seatIds }: BuyInput, items?: Pick<CartItem, 'id' | 'ticket_type_id' | 'quantity'>[]): Promise<string | null> {
    // Pelepasan hold sebelumnya harus selesai dulu, agar tidak menghapus hold yang baru dibuat.
    await lastRelease;
    for (const item of items ?? (await OrderService.getCart(token)).items) await OrderService.removeItem(token, item.ticket_type_id);
    const expirations: number[] = [];
    // Kursi dulu: hold kursi menambah jumlah item, sedangkan PUT /cart/items menimpanya.
    if (seatMapId && seatIds.length) {
      const reservation = await OrderService.reserveSeats(token, seatMapId, seatIds);
      const expiresAt = Date.parse(reservation.expires_at);
      if (Number.isFinite(expiresAt)) expirations.push(expiresAt);
    }
    for (const [ticketTypeId, quantity] of Object.entries(quantities)) {
      if (quantity > 0) {
        const item = await OrderService.setItem(token, ticketTypeId, quantity);
        const expiresAt = Date.parse(item.lock_expires_at);
        if (Number.isFinite(expiresAt)) expirations.push(expiresAt);
      }
    }
    return expirations.length ? new Date(Math.min(...expirations)).toISOString() : null;
  },

  // Lepas hold saat pembeli meninggalkan pembayaran sebelum order dibuat. Gagal dilepas tidak apa: hold kedaluwarsa sendiri.
  releaseHold(token: string, ticketTypeIds: string[]) {
    lastRelease = Promise.allSettled(ticketTypeIds.map((id) => OrderService.removeItem(token, id)));
    return lastRelease;
  },
};
