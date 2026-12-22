import { request } from './client';
import type { LoginRequest, MeResponse, RegisterRequest, TokenResponse } from './types';

export const authApi = {
  register: (body: RegisterRequest) => request<TokenResponse>('/api/v1/auth/register', { method: 'POST', body, auth: false }),
  login: (body: LoginRequest) => request<TokenResponse>('/api/v1/auth/login', { method: 'POST', body, auth: false }),
  logout: (refreshToken: string) =>
    request<void>('/api/v1/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }),
  verifyEmail: (token: string) =>
    request<void>('/api/v1/auth/verify-email', { method: 'POST', body: { token }, auth: false }),
  resendVerification: () => request<void>('/api/v1/me/email-verification', { method: 'POST' }),
  /** Always succeeds, so it never tells whether the email has an account. */
  forgotPassword: (email: string) =>
    request<void>('/api/v1/auth/password/forgot', { method: 'POST', body: { email }, auth: false }),
  /** Signs out every session of the account. */
  resetPassword: (token: string, newPassword: string) =>
    request<void>('/api/v1/auth/password/reset', { method: 'POST', body: { token, newPassword }, auth: false }),
  me: () => request<MeResponse>('/api/v1/me'),
  uploadAvatar: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<MeResponse>('/api/v1/me/avatar', { method: 'PUT', body });
  },
  deleteAvatar: () => request<MeResponse>('/api/v1/me/avatar', { method: 'DELETE' }),
};
