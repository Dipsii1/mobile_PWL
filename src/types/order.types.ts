// Disamakan dengan Backend_UKK — src/modules/cart & src/modules/payment.
export type CartItem = {
  id: string;
  ticket_type_id: string;
  quantity: number;
};

export type Cart = { items: CartItem[] };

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
