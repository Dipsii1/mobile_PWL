import { ApiError, request } from '@/lib/api';
import type { BackendEventDetail, EventFilterOptions, EventListResult, EventQuery, SeatMap } from '@/types/event.types';

export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID')}`;
}

export const EventService = {
  getAll: (query?: EventQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));
    if (query?.search) params.set('search', query.search);
    if (query?.category && query.category !== 'Semua') params.set('category', query.category);
    if (query?.location) params.set('location', query.location);
    if (query?.upcoming) params.set('upcoming', 'true');

    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<EventListResult>(`/events${qs}`, { signal });
  },

  getFilters: (signal?: AbortSignal) => request<EventFilterOptions>('/events/filters', { signal }),

  getById: (id: string | number, signal?: AbortSignal) =>
    request<BackendEventDetail>(`/events/${encodeURIComponent(id)}`, { signal }),

  // 404 = event belum punya denah.
  getSeatMap: (id: string | number, signal?: AbortSignal) =>
    request<SeatMap>(`/events/${encodeURIComponent(id)}/seat-map`, { signal }).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
};
