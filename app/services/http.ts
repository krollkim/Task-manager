// Same-origin JSON client + the app-wide "session expired" signal.
//
//   const tasks = await apiFetch<Task[]>('/api/tasks');
//   await apiFetch('/api/tasks', { method: 'POST', body: newTask }, 'Failed to add task');
//
// Errors are thrown as ApiError (message = the server's { error } / { message }, status = HTTP status).
// Any 401 outside the auth endpoints dispatches `auth:unauthorized` on window; AuthContext listens,
// clears the user and sends them to /login. Axios instances get the same signal via
// attachUnauthorizedInterceptor (installed on the default axios instance below).
import axios, { AxiosInstance } from 'axios';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { isLocale } from '@/i18n/locale';

export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

/**
 * The dictionary of the language the page shows, for text made outside React (this file's own fallbacks,
 * AuthServices). <html lang> is the source: the root layout renders it, a language switch updates it.
 * English on the server.
 */
export function uiMessages(): Messages {
  const lang = typeof document === 'undefined' ? null : document.documentElement.lang;
  return MESSAGES[isLocale(lang) ? lang : 'en'];
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

// A 401 from these means "not logged in" / "wrong credentials", not "your session expired"
const isAuthEndpoint = (url: string) => /\/auth\/(me|login|register|logout|google)(\/|\?|$)/.test(url);

const notifyUnauthorized = (url: string) => {
  if (typeof window === 'undefined' || isAuthEndpoint(url)) return;
  window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
};

export interface ApiFetchInit extends Omit<RequestInit, 'body'> {
  /** Plain objects/arrays are sent as JSON; strings, FormData, Blob etc. are passed through. */
  body?: unknown;
}

const isRawBody = (body: unknown) =>
  typeof body === 'string' ||
  (typeof FormData !== 'undefined' && body instanceof FormData) ||
  (typeof Blob !== 'undefined' && body instanceof Blob) ||
  (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) ||
  body instanceof ArrayBuffer;

export async function apiFetch<T = unknown>(
  path: string,
  init: ApiFetchInit = {},
  fallbackMessage?: string
): Promise<T> {
  const { body, headers, ...rest } = init;
  const finalHeaders = new Headers(headers);
  let finalBody: BodyInit | undefined;

  if (body !== undefined) {
    if (isRawBody(body)) {
      finalBody = body as BodyInit;
    } else {
      finalBody = JSON.stringify(body);
      if (!finalHeaders.has('Content-Type')) finalHeaders.set('Content-Type', 'application/json');
    }
  }
  if (!finalHeaders.has('Accept')) finalHeaders.set('Accept', 'application/json');

  let response: Response;
  try {
    response = await fetch(path, { credentials: 'include', ...rest, headers: finalHeaders, body: finalBody });
  } catch {
    throw new ApiError(uiMessages().shell.errors.network, 0);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized(path);
    const body = data && typeof data === 'object' ? (data as { error?: unknown; message?: unknown }) : {};
    const serverMessage = [body.error, body.message].find(
      (m): m is string => typeof m === 'string' && m !== ''
    );
    throw new ApiError(
      serverMessage || fallbackMessage || uiMessages().shell.errors.requestFailed(response.status),
      response.status,
      data
    );
  }

  return data as T;
}

const INTERCEPTOR_KEY = '__authUnauthorizedInterceptor';

/** Fire `auth:unauthorized` for 401 responses on this axios instance (idempotent across hot reloads). */
export function attachUnauthorizedInterceptor(instance: AxiosInstance): void {
  const holder = instance as unknown as Record<string, number | undefined>;
  if (holder[INTERCEPTOR_KEY] !== undefined) {
    instance.interceptors.response.eject(holder[INTERCEPTOR_KEY] as number);
  }
  holder[INTERCEPTOR_KEY] = instance.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error?.response?.status === 401) {
        const config = error.config || {};
        notifyUnauthorized(`${config.baseURL || ''}${config.url || ''}`);
      }
      return Promise.reject(error);
    }
  );
}

// Default axios instance (AuthServices). Instances made with axios.create() have their own
// interceptor list and must call attachUnauthorizedInterceptor themselves.
if (typeof window !== 'undefined') attachUnauthorizedInterceptor(axios);
