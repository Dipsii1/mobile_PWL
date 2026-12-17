import { request } from '@/lib/api';
import type { PromoBanner } from '@/types/banner.types';

export const BannerService = {
  getActive: () => request<PromoBanner[]>('/banners'),
};
