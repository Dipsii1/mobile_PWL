export type BackendTicketType = {
  id: string | number;
  public_id: string;
  name: string;
  description?: string | null;
  price: number;
  quota: number;
  sold: number;
  max_purchase?: number;
  wave?: number;
  status: string;
  price_formatted?: string;
};

export type BackendVenue = {
  id: string | number;
  public_id: string;
  name: string;
  slug?: string;
  address?: string | null;
  city?: {
    id: string | number;
    name: string;
    province?: {
      id: string | number;
      name: string;
    };
  };
};

export type BackendCategory = {
  id: string | number;
  public_id: string;
  name: string;
  slug?: string;
};

export type BackendEvent = {
  id: string | number;
  public_id: string;
  title: string;
  slug: string;
  summary?: string | null;
  description?: string | null;
  banner?: string | null;
  thumbnail?: string | null;
  start_at: string;
  end_at: string;
  is_featured?: boolean;
  category?: BackendCategory;
  venue?: BackendVenue;
  ticketTypes?: BackendTicketType[];
};

export type BackendEventDetail = BackendEvent & {
  poster?: string | null;
};

export type EventListResult = {
  data: BackendEvent[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type EventQuery = {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  location?: string;
  date?: string;
};
