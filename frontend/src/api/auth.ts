import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosInstance } from './mutator';

// Auth endpoints are hand-written (cookie-based, outside the OpenAPI contract).
export interface Me {
  id: number;
  username: string;
}

const authApi = {
  me: () => axiosInstance.get<Me>('/api/auth/me').then((r) => r.data),
  login: (username: string, password: string) =>
    axiosInstance.post<Me>('/api/auth/login', { username, password }).then((r) => r.data),
  logout: () => axiosInstance.post('/api/auth/logout').then(() => undefined),
};

export const ME_KEY = ['me'] as const;

/** Current user; 401 → error (not retried) so the app shows the login screen. */
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: authApi.me, retry: false, staleTime: 60_000 });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { username: string; password: string }) => authApi.login(v.username, v.password),
    onSuccess: (me) => qc.setQueryData(ME_KEY, me),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      qc.setQueryData(ME_KEY, null);
      qc.clear(); // drop cached tasks/views from the previous session
    },
  });
}
