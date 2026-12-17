import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import { AuthService } from '@/services/auth.service';

type VerificationState = 'loading' | 'success' | 'error';

export default function VerifyEmailScreen() {
  const { token: rawToken } = useLocalSearchParams<{ token?: string | string[] }>();
  const token = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [state, setState] = useState<VerificationState>(() => token ? 'loading' : 'error');
  const [message, setMessage] = useState('Tautan verifikasi tidak memiliki token. Minta tautan baru dari halaman masuk.');

  useEffect(() => {
    if (!token) return;
    let active = true;
    AuthService.confirmEmailVerification(token).then(
      (result) => {
        if (!active) return;
        setMessage(result.message);
        setState('success');
      },
      (error: unknown) => {
        if (!active) return;
        setMessage(error instanceof ApiError ? error.message : 'Verifikasi gagal. Periksa koneksi lalu coba lagi.');
        setState('error');
      },
    );
    return () => {
      active = false;
    };
  }, [token]);

  const success = state === 'success';

  return (
    <View className="flex-1 items-center justify-center bg-page px-6" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="light" />
      <View className="w-full max-w-[440px] items-center gap-4 rounded-3xl border border-line bg-card p-6">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-accent-soft">
          {state === 'loading' ? <ActivityIndicator color={T.accent} size="large" /> : (
            <Icon name={success ? 'mark_email_read' : 'mail_lock'} size={32} color={T.glow} />
          )}
        </View>
        <Text accessibilityRole="header" className="text-center text-2xl font-extrabold text-fg">
          {state === 'loading' ? 'Memverifikasi email' : success ? 'Email terverifikasi' : 'Verifikasi gagal'}
        </Text>
        <Text accessibilityLiveRegion="polite" className="text-center text-sm leading-6 text-muted">
          {state === 'loading' ? 'Tunggu sebentar, kami sedang memeriksa tautan verifikasi kamu.' : message}
        </Text>
        {state !== 'loading' && (
          <PressableScale
            onPress={() => success && user ? router.replace('/home') : router.replace({ pathname: '/auth', params: { mode: 'login' } })}
            accessibilityRole="button"
            className="mt-2 h-12 w-full flex-row items-center justify-center gap-2 rounded-full bg-accent">
            <Text className="font-extrabold text-on-accent">{success && user ? 'Kembali ke Home' : 'Ke halaman masuk'}</Text>
            <Icon name="arrow_forward" size={19} color={T.onAccent} />
          </PressableScale>
        )}
      </View>
    </View>
  );
}
