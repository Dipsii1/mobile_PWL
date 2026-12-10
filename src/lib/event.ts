import { CATEGORIES, CATEGORY_ICON } from '@/data/events';
import { formatRupiah } from '@/services/event.service';
import type { BackendCategory, BackendEvent, BackendTicketType } from '@/types/event.types';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const eventDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const eventTime = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Jakarta',
});

// Hitung tanggal kalender WIB tanpa bergantung pada zona waktu perangkat.
export function getWeekendBounds(now: number) {
  const calendar = new Date(now + WIB_OFFSET_MS);
  const weekday = calendar.getUTCDay();
  const daysToSaturday = weekday === 0 ? -1 : 6 - weekday;
  calendar.setUTCDate(calendar.getUTCDate() + daysToSaturday);
  calendar.setUTCHours(0, 0, 0, 0);
  const start = calendar.getTime() - WIB_OFFSET_MS;

  calendar.setUTCDate(calendar.getUTCDate() + 2);
  return { start, end: calendar.getTime() - WIB_OFFSET_MS };
}

export function formatEventDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Jadwal menyusul' : eventDate.format(date);
}

export function formatEventTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Waktu menyusul' : `${eventTime.format(date)} WIB`;
}

export function getEventCategory(category?: BackendCategory) {
  const name = category?.name.trim() || 'Acara';
  const slug = (category?.slug?.trim() || name).toLowerCase();
  const known = CATEGORIES.find((entry) => entry.toLowerCase() === name.toLowerCase());
  return { name, slug, icon: known ? CATEGORY_ICON[known] : 'confirmation_number' };
}

export function formatTicketPrice(ticket: BackendTicketType) {
  return ticket.price === 0 ? 'Gratis' : ticket.price_formatted || formatRupiah(ticket.price);
}

export function getStartingPrice(event: BackendEvent) {
  const lowest = event.ticketTypes?.reduce<BackendTicketType | undefined>(
    (price, ticket) => (!price || ticket.price < price.price ? ticket : price),
    undefined,
  );
  if (!lowest) return 'Info tiket segera hadir';
  return lowest.price === 0 ? 'Gratis' : `Mulai ${formatTicketPrice(lowest)}`;
}
