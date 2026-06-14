import Axios, { type AxiosError, type AxiosRequestConfig } from 'axios';

/**
 * The HTTP client orval generates against (its canonical "custom instance"
 * pattern). withCredentials sends the httpOnly session cookie on every request;
 * CSRF defense is the SameSite=Lax cookie (ADR-0005), so no token handling here.
 */
export const axiosInstance = Axios.create({ baseURL: '', withCredentials: true });

// Lets the app react to session expiry (a 401 on any data call → show login).
let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(handler: () => void) {
  onUnauthorized = handler;
}

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const url = error.config?.url ?? '';
    if (error.response?.status === 401 && !url.includes('/api/auth/')) {
      onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);

export const customAxios = <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => axiosInstance({ ...config, ...options }).then((r) => r.data);

export type ErrorType<E> = AxiosError<E>;
