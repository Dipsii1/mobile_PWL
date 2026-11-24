// Tipe data event konser Tixo.
export type Category = 'Semua' | 'Musik' | 'Olahraga' | 'Seminar' | 'Festival';

export type TixoEvent = {
  id: string;
  title: string;
  category: Exclude<Category, 'Semua'>;
  date: string;
  day: string;
  month: string;
  place: string;
  price: string;
  icon: string;
  tint: string;
  tintSoft: string;
  image?: string;
};

export const CATEGORIES: Category[] = ['Semua', 'Musik', 'Olahraga', 'Seminar', 'Festival'];

export const CATEGORY_ICON: Record<Category, string> = {
  Semua: 'apps',
  Musik: 'music_note',
  Olahraga: 'sports_soccer',
  Seminar: 'school',
  Festival: 'celebration',
};

// Data real diambil dari backend melalui EventService.
export const EVENTS: TixoEvent[] = [];
