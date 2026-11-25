import axios from 'axios';

const DEFAULT_BASE = 'http://localhost:4000';

// Base URL can be overridden per-PC via local config (e.g. server on another machine).
let baseURL = DEFAULT_BASE;

export function setApiBaseUrl(url: string | undefined) {
  baseURL = url && url.trim() ? url.trim().replace(/\/$/, '') : DEFAULT_BASE;
  api.defaults.baseURL = baseURL;
}

export const api = axios.create({
  baseURL,
  timeout: 15000,
});

// Attach the access token on every request if present.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Shape matches the server's { success, data, message, error } envelope.
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

/** Unwrap the server envelope, throwing a readable error on failure. */
export async function unwrap<T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    const res = await p;
    if (!res.data.success) {
      throw new Error(res.data.error ?? 'Request failed');
    }
    return res.data.data as T;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const msg =
        (err.response?.data as ApiResponse | undefined)?.error ??
        err.message ??
        'Network error';
      throw new Error(msg);
    }
    throw err;
  }
}
