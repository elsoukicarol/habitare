export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface NotificationChannel {
  send(userId: string, payload: NotificationPayload): Promise<void>;
  sendBulk(userIds: string[], payload: NotificationPayload): Promise<void>;
}
