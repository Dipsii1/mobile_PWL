// Disamakan dengan Backend_UKK — src/modules/cart & src/modules/payment.
export type CartItem = {
  id: string;
  ticket_type_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  unit_price_formatted: string;
  subtotal_formatted: string;
  lock_expires_at: string | null;
  ticket_type: {
    id: string;
    name: string;
    event: { id: string; title: string; status: string; is_published: boolean };
  };
};

export type Cart = {
  id?: string;
  public_id?: string;
  items: CartItem[];
  subtotal: number;
  subtotal_formatted: string;
};

export type Order = {
  id: string;
  order_number: string;
  total_formatted: string;
};

export type PaymentStatus = {
  order_number: string;
  order_status: string;
  payment_status: string | null;
};

// Midtrans Core API: aplikasi menampilkan sendiri nomor VA / QR / tombol GoPay.
export type PaymentMethod = 'qris' | 'gopay' | 'bca_va' | 'bni_va' | 'bri_va' | 'permata_va';

export type PaymentResult = {
  payment_id: string;
  order_id: string;
  order_number: string;
  gross_amount: number;
  status: string;
  payment_method: PaymentMethod | null;
  va_number: string | null;
  qr_url: string | null;
  deeplink_url: string | null;
  expired_at: string | null;
};

// Disamakan dengan Backend_UKK — src/modules/order/order.types.ts (GET /me/orders).
export type OrderStatus = 'pending' | 'paid' | 'expired' | 'cancelled' | 'refunded';

export type MyOrder = {
  id: string;
  order_number: string;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  service_fee: number;
  total: number;
  expired_at: string | null;
  created_at: string;
  items: {
    quantity: number;
    price: number;
    subtotal: number;
    ticket_type: { id: string; name: string };
    event: {
      id: string;
      title: string;
      start_at: string;
      banner: string | null;
      thumbnail: string | null;
      venue: { name: string };
    };
  }[];
  payment: {
    method: PaymentMethod | null;
    status: string;
    va_number: string | null;
    qr_url: string | null;
    deeplink_url: string | null;
  } | null;
};

// Disamakan dengan Backend_UKK — src/modules/ticket/ticket.types.ts (GET /me/tickets).
export type MyTicket = {
  id: string;
  public_id: string;
  ticket_code: string;
  status: 'UNUSED' | 'USED' | 'CANCELLED' | 'EXPIRED';
  checked_in_at: string | null;
  order: { id: string; order_number: string };
  ticket_type: { id: string; name: string };
  event: {
    id: string;
    title: string;
    slug: string;
    gate_open_at: string | null;
    start_at: string;
    end_at: string;
    banner: string | null;
    thumbnail: string | null;
    venue: { name: string; address: string | null };
  };
  /** PNG data URL berisi token acak e-ticket. */
  qr_code: string;
};

export type ListResult<T> = { data: T[]; total: number; page: number; limit: number; totalPages: number };
