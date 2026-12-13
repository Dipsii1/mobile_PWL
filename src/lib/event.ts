import { CATEGORY_ICON } from '@/data/events';
import { formatRupiah } from '@/services/event.service';
import type { BackendCategory, BackendTicketType } from '@/types/event.types';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const eventDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const eventDay = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: '2-digit',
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

// "Selasa, 07 Apr 2026, 14.30 WIB"
export function formatEventSchedule(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Jadwal menyusul' : `${eventDay.format(date)}, ${eventTime.format(date)} WIB`;
}

export function formatEventTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Waktu menyusul' : `${eventTime.format(date)} WIB`;
}

export function getEventCategory(category?: BackendCategory) {
  const name = category?.name.trim() || 'Acara';
  const slug = (category?.slug?.trim() || name).toLowerCase();
  return { name, slug, icon: CATEGORY_ICON[name.toLowerCase()] ?? 'confirmation_number' };
}

export function formatTicketPrice(ticket: BackendTicketType) {
  return ticket.price === 0 ? 'Gratis' : ticket.price_formatted || formatRupiah(ticket.price);
}
