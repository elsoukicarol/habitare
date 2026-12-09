export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Time-critical: high priority on Android, time-sensitive on iOS. */
  urgent?: boolean;
}

export interface NotificationChannel {
  send(userId: string, payload: NotificationPayload): Promise<void>;
  sendBulk(userIds: string[], payload: NotificationPayload): Promise<void>;
}
