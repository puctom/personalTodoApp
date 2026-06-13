import Axios, { type AxiosError, type AxiosRequestConfig } from 'axios';

/**
 * The HTTP client orval generates against (its canonical "custom instance"
 * pattern). Same-origin baseURL: in dev Vite proxies /api to the backend.
 * axios throws on non-2xx, so TanStack Query treats them as errors; we unwrap
 * to the response body so generated calls return the payload directly.
 */
export const axiosInstance = Axios.create({ baseURL: '' });

export const customAxios = <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => axiosInstance({ ...config, ...options }).then((r) => r.data);

export type ErrorType<E> = AxiosError<E>;
