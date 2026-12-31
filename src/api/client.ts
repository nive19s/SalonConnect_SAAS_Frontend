import { ApiError, type ErrorCode, type FieldError } from './errors';
import { tokenStore } from './tokenStore';
import type { AffectedBooking, TokenResponse } from './types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');

export function apiAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Fired when the refresh token is rejected, so the UI can drop the session. */
export const SESSION_ENDED_EVENT = 'glamora:session-ended';

interface RawOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface RequestOptions extends Omit<RawOptions, 'token'> {
  /** Attach the bearer token (default true). Auth endpoints pass false. */
  auth?: boolean;
}

/** Sends a request. Throws an ApiError unless the API answered with success. */
async function send(path: string, opts: RawOptions, accept = 'application/json'): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const headers: Record<string, string> = { Accept: accept };
  if (opts.body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? (isFormData ? (opts.body as FormData) : JSON.stringify(opts.body)) : undefined,
      signal: opts.signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError(0, 'NETWORK_ERROR', 'Network error');
  }

  if (!res.ok) throw toApiError(res.status, safeParse(await res.text()), res.headers.get('X-Correlation-Id') ?? undefined);
  return res;
}

async function rawFetch<T>(path: string, opts: RawOptions): Promise<T> {
  const res = await send(path, opts);
  return (res.status === 204 ? undefined : safeParse(await res.text())) as T;
}

const safeParse = (text: string): unknown => {
  try { return JSON.parse(text); } catch { return undefined; }
};

function toApiError(status: number, body: unknown, headerCorrelationId?: string): ApiError {
  const problem = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const code = (typeof problem.code === 'string' ? problem.code : status >= 500 ? 'INTERNAL_ERROR' : 'UNKNOWN') as ErrorCode;
  const detail = typeof problem.detail === 'string' ? problem.detail : 'Request failed.';
  const correlationId = typeof problem.correlationId === 'string' ? problem.correlationId : headerCorrelationId;
  const fieldErrors = Array.isArray(problem.errors) ? (problem.errors as FieldError[]) : [];
  const affectedBookings = Array.isArray(problem.affectedBookings) ? (problem.affectedBookings as AffectedBooking[]) : [];
  return new ApiError(status, code, detail, correlationId, fieldErrors, affectedBookings);
}

// ---------------------------------------------------------------- refresh

let inFlightRefresh: Promise<boolean> | null = null;

/**
 * Refresh tokens rotate on every use, and the API treats re-use of an old token as theft
 * (it revokes ALL sessions). So refreshes must never run in parallel:
 *  - within one tab, concurrent callers share one promise;
 *  - across tabs, the Web Locks API serialises them, and the latest token is re-read from storage inside the lock.
 */
export function refreshSession(): Promise<boolean> {
  if (!inFlightRefresh) {
    const run: Promise<boolean> = navigator.locks ? (navigator.locks.request('glamora-refresh', runRefresh) as unknown as Promise<boolean>) : runRefresh();
    inFlightRefresh = run.finally(() => { inFlightRefresh = null; });
  }
  return inFlightRefresh;
}

async function runRefresh(): Promise<boolean> {
  const refreshToken = tokenStore.getRefreshToken();
  if (!refreshToken) return false;
  try {
    const session = await rawFetch<TokenResponse>('/api/v1/auth/refresh', { method: 'POST', body: { refreshToken } });
    tokenStore.setSession(session);
    return true;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'NETWORK_ERROR') throw e; // offline: keep the session
    tokenStore.clear();
    window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
    return false;
  }
}

// ---------------------------------------------------------------- public API

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { auth = true, ...rest } = opts;
  if (!auth) return rawFetch<T>(path, { ...rest, token: null });
  return withSession((token) => rawFetch<T>(path, { ...rest, token }));
}

/** Downloads a file that needs a sign-in, e.g. a CSV export or a private photo. */
export async function requestFile(path: string, accept: string): Promise<Blob> {
  // Errors come as problem details, so that has to be acceptable too.
  const res = await withSession((token) => send(path, { token }, `${accept}, application/problem+json, application/json`));
  return res.blob();
}

/** Runs a call with the access token, and once more after a refresh if the API says the token is no longer valid. */
async function withSession<T>(call: (token: string | null) => Promise<T>): Promise<T> {
  if (tokenStore.hasRefreshToken() && tokenStore.accessExpiresSoon()) await refreshSession();
  try {
    return await call(tokenStore.getAccessToken());
  } catch (e) {
    const expired = e instanceof ApiError && e.status === 401 && (e.code === 'INVALID_TOKEN' || e.code === 'UNAUTHENTICATED');
    if (expired && tokenStore.hasRefreshToken() && (await refreshSession())) return call(tokenStore.getAccessToken());
    throw e;
  }
}

/** A fresh key per user action. Keep the same key for retries of the same action. */
export const newIdempotencyKey = (): string => crypto.randomUUID();
