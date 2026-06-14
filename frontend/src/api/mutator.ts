import Axios, { type AxiosError, type AxiosRequestConfig } from 'axios';

/**
 * The HTTP client orval generates against (its canonical "custom instance"
 * pattern). withCredentials sends the session cookie and lets axios echo the
 * CSRF token (XSRF-TOKEN cookie → X-XSRF-TOKEN header, matching Spring's
 * CookieCsrfTokenRepository). Same-origin in dev via the Vite proxy.
 */
export const axiosInstance = Axios.create({ baseURL: '', withCredentials: true });

// Always attach the CSRF token from the cookie (Spring's CookieCsrfTokenRepository
// writes XSRF-TOKEN; it expects X-XSRF-TOKEN back). Explicit, rather than relying
// on axios's same-origin auto-detection, which is flaky through the dev proxy.
axiosInstance.interceptors.request.use((config) => {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (match) {
    config.headers.set('X-XSRF-TOKEN', decodeURIComponent(match[1]));
  }
  return config;
});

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
