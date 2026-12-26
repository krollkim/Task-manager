import axios from 'axios';
// Also installs the 401 → `auth:unauthorized` interceptor on the default axios instance
import { ApiError, apiFetch, uiMessages } from '@/services/http';
import type { AccountUser } from '@/lib/publicUser';

const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

axios.defaults.withCredentials = true;

interface RegisterData {
  name: string;
  email: string;
  password: string;
}

interface LoginCredentials {
  email: string;
  password: string;
}

/** Login, register and /auth/me all answer the whole account (lib/publicUser.ts toAccountUser) */
interface AuthResponse {
  user: AccountUser;
}

// Fallback texts (the server answered without a message of its own) come from uiMessages(): the language the
// page shows when the request fails.

/** The server's own text ({ error } or { message }) when the request got an answer */
const serverMessage = (error: unknown): string | undefined => {
  if (!axios.isAxiosError(error)) return undefined;
  const body = error.response?.data as { error?: unknown; message?: unknown } | undefined;
  return [body?.error, body?.message].find((m): m is string => typeof m === 'string' && m !== '');
};

// Register a new user
export const registerUser = async (userData: RegisterData): Promise<AuthResponse> => {
  try {
    const { data } = await axios.post<AuthResponse>(`${apiUrl}/auth/register`, userData);
    return data;
  } catch (error) {
    throw new Error(serverMessage(error) || uiMessages().auth.requests.registerFailed);
  }
};

// Login user
export const loginUser = async (credentials: LoginCredentials): Promise<AuthResponse> => {
  try {
    const { data } = await axios.post<AuthResponse>(`${apiUrl}/auth/login`, credentials);
    return data;
  } catch (error) {
    throw new Error(serverMessage(error) || uiMessages().auth.requests.loginFailed);
  }
};

// "Forgot password?": emails a link if there's an account for this address (the answer doesn't say).
// `next` = where to continue after the reset, e.g. back to an invite
export const requestPasswordReset = (email: string, next: string | null): Promise<unknown> =>
  apiFetch(`${apiUrl}/auth/password-reset`, { method: 'POST', body: { email, next } }, uiMessages().auth.requests.sendLinkFailed);

const resetLinkUrl = (token: string) => `${apiUrl}/auth/password-reset/${encodeURIComponent(token)}`;

/** The link was used or has expired (410) — as opposed to "couldn't ask the server" */
export const isResetLinkGone = (error: unknown): boolean => error instanceof ApiError && error.status === 410;

// The address of the account a reset link belongs to. Throws: isResetLinkGone, or no / a bad answer
export const checkResetLink = async (token: string): Promise<string> => {
  const { email } = await apiFetch<{ email: string }>(resetLinkUrl(token), {}, uiMessages().auth.requests.checkLinkFailed);
  return email;
};

// Sets the new password; the server signs the user in with the same answer as login
export const resetPassword = (token: string, password: string): Promise<AuthResponse> =>
  apiFetch<AuthResponse>(
    resetLinkUrl(token),
    { method: 'POST', body: { password } },
    uiMessages().auth.requests.changePasswordFailed
  );

// Logout user (call server to clear cookie). Throws if the server didn't clear it,
// so the caller can keep the user logged in instead of pretending it worked.
export const logoutUser = async (): Promise<void> => {
  try {
    await axios.post(`${apiUrl}/auth/logout`);
  } catch (error) {
    const answered = axios.isAxiosError(error) && !!error.response;
    throw new Error(
      serverMessage(error) ||
        (answered ? uiMessages().auth.requests.logoutFailed : uiMessages().shell.errors.network)
    );
  }
};

/**
 * The session check failed without an answer about the session: `status` = the server's error status, or
 * null when nothing answered (server down / restarting, offline). The message is in the page's language
 * when it failed; AuthContext words it again from `status`, so it follows a language switch.
 */
export class SessionCheckError extends Error {
  status: number | null;

  constructor(status: number | null) {
    const t = uiMessages();
    super(status ? t.auth.session.serverProblem(status) : t.auth.session.noAnswer);
    this.name = 'SessionCheckError';
    this.status = status;
  }
}

// Who is logged in. null = nobody (the server said 401). Anything else — no answer (server down,
// offline) or a server error (e.g. the database is unreachable) — throws a SessionCheckError: we don't
// know, and treating it as "logged out" would bounce a signed-in user to /login.
export const checkAuthStatus = async (): Promise<AuthResponse['user'] | null> => {
  try {
    const { data } = await axios.get<Partial<AuthResponse> | null>(`${apiUrl}/auth/me`);
    return data?.user ?? null;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status === 401) return null;
    throw new SessionCheckError(status ?? null);
  }
};
