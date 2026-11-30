import axios from 'axios';
// Installs the 401 → `auth:unauthorized` interceptor on the default axios instance
import '@/services/http';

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

interface AuthResponse {
  user: {
    id: string;
    name: string;
    email: string;
  };
}

// Register a new user
export const registerUser = async (userData: RegisterData): Promise<AuthResponse> => {
  try {
    const { data } = await axios.post(`${apiUrl}/auth/register`, userData);
    return data;
  } catch (error: any) {
    throw new Error(error.response?.data?.error || error.response?.data?.message || 'Registration failed');
  }
};

// Login user
export const loginUser = async (credentials: LoginCredentials): Promise<AuthResponse> => {
  try {
    const { data } = await axios.post(`${apiUrl}/auth/login`, credentials);
    return data;
  } catch (error: any) {
    throw new Error(error.response?.data?.error || error.response?.data?.message || 'Login failed');
  }
};

// Logout user (call server to clear cookie). Throws if the server didn't clear it,
// so the caller can keep the user logged in instead of pretending it worked.
export const logoutUser = async (): Promise<void> => {
  try {
    await axios.post(`${apiUrl}/auth/logout`);
  } catch (error: any) {
    throw new Error(
      error.response?.data?.error ||
        error.response?.data?.message ||
        (error.response ? 'Logout failed' : 'Network error — check your connection and try again')
    );
  }
};

// Who is logged in. null = nobody (the server said 401). Anything else — no answer (server down,
// offline) or a server error (e.g. the database is unreachable) — throws: we don't know, and treating
// it as "logged out" would bounce a signed-in user to /login.
export const checkAuthStatus = async (): Promise<AuthResponse['user'] | null> => {
  try {
    const { data } = await axios.get(`${apiUrl}/auth/me`);
    return data?.user ?? null;
  } catch (error: any) {
    const status: number | undefined = error?.response?.status;
    if (status === 401) return null;
    throw new Error(
      status
        ? `The server ran into a problem (${status}).`
        : 'The server isn’t answering — it may be restarting, or you’re offline.'
    );
  }
};
