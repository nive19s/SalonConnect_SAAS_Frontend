import { request } from './client';
import type {
  BookingReviewState,
  CreateReviewRequest,
  ModerationReviewItem,
  PageResponse,
  ReviewRecord,
  ReviewReportResponse,
  ReviewStatus,
} from './types';

export const reviewsApi = {
  getBookingReviewState: (bookingId: string) =>
    request<BookingReviewState>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/review`),

  submitBookingReview: (bookingId: string, body: CreateReviewRequest, idempotencyKey: string) =>
    request<ReviewRecord>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/reviews`, {
      method: 'POST',
      body,
      idempotencyKey,
    }),

  reportReview: (reviewId: string, reason: string) =>
    request<ReviewReportResponse>(`/api/v1/reviews/${encodeURIComponent(reviewId)}/reports`, {
      method: 'POST',
      body: { reason },
    }),

  listForSalon: (salonId: string, page = 0, size = 20) =>
    request<PageResponse<ReviewRecord>>(
      `/api/v1/salon-businesses/${encodeURIComponent(salonId)}/reviews?page=${page}&size=${size}`,
    ),

  listForPlatform: (params: { status?: ReviewStatus; reportedOnly?: boolean; page?: number; size?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.reportedOnly) qs.set('reportedOnly', 'true');
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 20));
    return request<PageResponse<ModerationReviewItem>>(`/api/v1/platform/reviews?${qs.toString()}`);
  },

  hideReview: (reviewId: string, reason: string) =>
    request<ModerationReviewItem>(`/api/v1/platform/reviews/${encodeURIComponent(reviewId)}/hide`, {
      method: 'POST',
      body: { reason },
    }),

  restoreReview: (reviewId: string, reason: string) =>
    request<ModerationReviewItem>(`/api/v1/platform/reviews/${encodeURIComponent(reviewId)}/restore`, {
      method: 'POST',
      body: { reason },
    }),

  dismissReport: (reportId: string, reason: string) =>
    request<void>(`/api/v1/platform/review-reports/${encodeURIComponent(reportId)}/dismiss`, {
      method: 'POST',
      body: { reason },
    }),
};
