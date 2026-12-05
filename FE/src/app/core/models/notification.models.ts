/** Mirrors BE-02 section 5.1. */
export type NotificationStatus = 'queued' | 'processing' | 'delivered' | 'failed';

export interface NotificationItem {
  id: string;
  to: string;
  subject: string;
  status: NotificationStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAttempt {
  attempt: number;
  status: 'success' | 'failed';
  errorMessage: string | null;
  attemptedAt: string;
}

export interface NotificationDetail extends NotificationItem {
  body: string;
  lastError: string | null;
  deliveredAt: string | null;
  deliveryAttempts: DeliveryAttempt[];
}

/** `page` is 1-based. */
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Stats {
  queued: number;
  processing: number;
  delivered: number;
  failed: number;
}

export interface SendRequest {
  to: string;
  subject: string;
  body: string;
}

export interface SendResponse {
  id: string;
  status: NotificationStatus;
}
