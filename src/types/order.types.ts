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

export type PaymentResult = {
  order_number: string;
  snap_token: string | null;
  redirect_url: string | null;
};
