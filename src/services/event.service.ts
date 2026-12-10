import { ApiError, request } from '@/lib/api';
import type { BackendEvent, BackendEventDetail, EventListResult, EventQuery, SeatMap } from '@/types/event.types';
import { CATEGORY_ICON, type Category, type TixoEvent } from '@/data/events';

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function formatEventDate(isoDate: string): { date: string; day: string; month: string } {
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return { date: 'Segera', day: '–', month: 'TBA' };
    const dayName = DAY_NAMES[d.getDay()] || 'Sen';
    const day = String(d.getDate());
    const month = MONTH_NAMES[d.getMonth()] || 'DES';
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return {
      date: `${dayName}, ${day} ${month} · ${hours}.${mins}`,
      day,
      month,
    };
  } catch {
    return { date: 'Segera', day: '–', month: 'TBA' };
  }
}

export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID')}`;
}

export function transformToTixoEvent(event: BackendEvent): TixoEvent {
  const { date, day, month } = formatEventDate(event.start_at);
  const minPrice =
    event.ticketTypes && event.ticketTypes.length > 0
      ? Math.min(...event.ticketTypes.map((t) => Number(t.price)))
      : 0;

  const cityName = event.venue?.city?.name ? `, ${event.venue.city.name}` : '';
  const venueName = event.venue?.name || 'Venue';
  const place = `${venueName}${cityName}`;

  const rawCat = event.category?.name || 'Musik';
  const categoryName = (['Musik', 'Olahraga', 'Seminar', 'Festival'].find(
    (c) => c.toLowerCase() === rawCat.toLowerCase(),
  ) || 'Musik') as Exclude<Category, 'Semua'>;

  return {
    id: String(event.id),
    title: event.title,
    category: categoryName,
    date,
    day,
    month,
    place,
    price: minPrice > 0 ? formatRupiah(minPrice) : 'Gratis',
    icon: CATEGORY_ICON[categoryName] || 'music_note',
    tint: '#FF4D00',
    tintSoft: '#FF4D0026',
    image: event.banner || event.thumbnail || undefined,
  };
}

export const EventService = {
  getAll: (query?: EventQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));
    if (query?.search) params.set('search', query.search);
    if (query?.category && query.category !== 'Semua') params.set('category', query.category);
    if (query?.location) params.set('location', query.location);
    if (query?.date) params.set('date', query.date);

    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<EventListResult>(`/events${qs}`, { signal });
  },

  getById: (id: string | number, signal?: AbortSignal) =>
    request<BackendEventDetail>(`/events/${encodeURIComponent(id)}`, { signal }),

  // 404 = event belum punya denah.
  getSeatMap: (id: string | number, signal?: AbortSignal) =>
    request<SeatMap>(`/events/${encodeURIComponent(id)}/seat-map`, { signal }).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
};
