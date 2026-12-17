import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { ApiError } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import { deleteItem, getItem, setItem } from '@/lib/token-storage';
import { AuthService } from '@/services/auth.service';
import { PUSH_TOKEN_KEY } from '@/lib/push-notifications';
import { NotificationService } from '@/services/notification.service';
import type {
  AuthUser,
  LoginInput,
  ProfileResult,
  RegisterInput,
  RegisterResult,
  UpdateProfileInput,
} from '@/types/auth.types';

const TOKEN_KEY = 'tixo.accessToken';
const USER_KEY = 'tixo.user';
const REFRESH_KEY = 'tixo.refreshToken';

// Simpan pasangan token baru segera, karena refresh token lama langsung direvoke backend.
async function refreshTokens(): Promise<string> {
  const { accessToken, refreshToken } = await AuthService.refreshToken(await getItem(REFRESH_KEY));
  await Promise.all([setItem(TOKEN_KEY, accessToken), refreshToken && setItem(REFRESH_KEY, refreshToken)]);
  return accessToken;
}

async function deleteSession() {
  disconnectSocket();
  await Promise.all([deleteItem(TOKEN_KEY), deleteItem(USER_KEY), deleteItem(REFRESH_KEY)]);
}

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<RegisterResult>;
  signOut: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<ProfileResult>;
  withAuth: <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshing = useRef<Promise<string> | null>(null);

  async function saveSession(nextToken: string, nextUser: AuthUser, refreshToken?: string) {
    await Promise.all([
      setItem(TOKEN_KEY, nextToken),
      setItem(USER_KEY, JSON.stringify(nextUser)),
      refreshToken && setItem(REFRESH_KEY, refreshToken),
    ]);
    setToken(nextToken);
    setUser(nextUser);
  }

  async function clearSession() {
    await deleteSession();
    setToken(null);
    setUser(null);
  }

  // Pulihkan sesi saat app dibuka: cek token ke /auth/me, refresh jika kedaluwarsa.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let restore: (() => void) | undefined;
      try {
        const [storedToken, storedUser] = await Promise.all([getItem(TOKEN_KEY), getItem(USER_KEY)]);
        if (!storedToken || !storedUser) return;
        const cachedUser = JSON.parse(storedUser) as AuthUser;
        restore = () => {
          setToken(storedToken);
          setUser(cachedUser);
        };

        let activeToken = storedToken;
        try {
          await AuthService.profile(activeToken);
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 401) {
            // Offline / server mati: tetap pakai sesi tersimpan.
            if (!cancelled) {
              setToken(storedToken);
              setUser(cachedUser);
            }
            return;
          }
          activeToken = await refreshTokens();
        }

        const profile = await AuthService.profile(activeToken);
        if (cancelled) return;
        await saveSession(activeToken, {
          public_id: profile.public_id,
          email: profile.email,
          full_name: profile.full_name ?? cachedUser.full_name,
          role: profile.role,
        });
      } catch (error) {
        if (cancelled) return;
        // Hanya 401 (refresh token ditolak) yang mengakhiri sesi; server/koneksi bermasalah tetap pakai sesi tersimpan.
        if (error instanceof ApiError && error.status === 401) await clearSession();
        else if (restore) restore();
        else await clearSession();
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Jalankan request ber-token; jika 401, refresh token sekali lalu ulangi.
  const withAuth = useCallback(
    async <T,>(call: (accessToken: string) => Promise<T>): Promise<T> => {
      if (!token) throw new ApiError('Sesi berakhir. Silakan masuk lagi.', 401, 'UNAUTHORIZED');
      try {
        return await call(token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
      }

      // Beberapa request 401 bersamaan cukup memakai satu refresh.
      refreshing.current ??= refreshTokens()
        .then((accessToken) => {
          setToken(accessToken);
          return accessToken;
        })
        .finally(() => {
          refreshing.current = null;
        });

      let fresh: string;
      try {
        fresh = await refreshing.current;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await deleteSession();
          setToken(null);
          setUser(null);
        }
        throw error;
      }
      return call(fresh);
    },
    [token],
  );

  async function signIn(input: LoginInput) {
    const result = await AuthService.login(input);
    await saveSession(result.accessToken, result.user, result.refreshToken);
  }

  function signUp(input: RegisterInput) {
    return AuthService.register(input);
  }

  async function updateProfile(input: UpdateProfileInput) {
    const profile = await withAuth((accessToken) => AuthService.updateProfile(accessToken, input));
    if (user) {
      // Simpan user saja: token bisa sudah diganti withAuth.
      const nextUser = { ...user, full_name: profile.full_name ?? user.full_name, email: profile.email };
      await setItem(USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
    }
    return profile;
  }

  async function signOut() {
    const pushToken = await getItem(PUSH_TOKEN_KEY);
    try {
      if (token && pushToken) await NotificationService.removePushToken(token, pushToken);
    } catch {
      // Tetap lanjut keluar walau penghapusan token push gagal.
    }
    await deleteItem(PUSH_TOKEN_KEY);
    try {
      if (token) await AuthService.logout(token);
    } catch {
      // Tetap hapus sesi lokal walau request gagal.
    }
    await clearSession();
  }

  return (
    <AuthContext value={{ user, token, isLoading, signIn, signUp, signOut, updateProfile, withAuth }}>{children}</AuthContext>
  );
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>.');
  return ctx;
}
