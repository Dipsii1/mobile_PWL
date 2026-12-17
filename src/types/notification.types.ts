export type NotificationType = 'order' | 'payment' | 'event' | 'system' | null;

export type AppNotification = {
  id: string;
  title: string;
  message: string | null;
  type: NotificationType;
  reference_type?: string | null;
  reference_id?: string | number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

export type NotificationList = {
  data: AppNotification[];
  total: number;
  unread: number;
  page: number;
  limit: number;
  totalPages: number;
};
