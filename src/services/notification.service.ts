import { request } from '@/lib/api';
import type { AppNotification, NotificationList } from '@/types/notification.types';

const PAGE_SIZE = 20;

export const NotificationService = {
  list: (token: string, page = 1) =>
    request<NotificationList>('/notifications?page=' + page + '&limit=' + PAGE_SIZE, { token }),

  markRead: (token: string, notificationId: string) =>
    request<AppNotification>('/notifications/' + encodeURIComponent(notificationId) + '/read', { method: 'PATCH', token }),

  registerPushToken: (accessToken: string, pushToken: string) =>
    request<null>('/notifications/push-tokens', { method: 'POST', body: { token: pushToken }, token: accessToken }),

  removePushToken: (accessToken: string, pushToken: string) =>
    request<null>('/notifications/push-tokens', { method: 'DELETE', body: { token: pushToken }, token: accessToken }),
};