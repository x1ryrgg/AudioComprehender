import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_BASE } from '../api/client';
import type { RegisterPayload, TokenPair, User } from '../api/types';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './tokens';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isSupervisor: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  // если в хранилище есть токены, сначала проверяем их запросом /me/
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAccessToken() || getRefreshToken()));

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    if (!getAccessToken() && !getRefreshToken()) return;
    api
      .get<User>('/me/')
      .then((response) => setUser(response.data))
      .catch(() => clearTokens())
      .finally(() => setLoading(false));
  }, []);

  // клиент API сообщает, что обновить токен не удалось
  useEffect(() => {
    window.addEventListener('auth:logout', logout);
    return () => window.removeEventListener('auth:logout', logout);
  }, [logout]);

  const login = useCallback(async (username: string, password: string) => {
    const { data } = await axios.post<TokenPair>(`${API_BASE}/auth/token/`, { username, password });
    setTokens(data.access, data.refresh);
    const me = await api.get<User>('/me/');
    setUser(me.data);
  }, []);

  const register = useCallback(
    async (payload: RegisterPayload) => {
      await axios.post(`${API_BASE}/register/`, payload);
      await login(payload.username, payload.password);
    },
    [login],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isSupervisor: user?.role === 'supervisor',
      login,
      register,
      logout,
      setUser,
    }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth нужно вызывать внутри AuthProvider');
  return context;
}
