import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '@/components/tixo/field';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { EASE_OUT, rise, smoothLayout, T } from '@/constants/tixo';
import { useShake } from '@/hooks/use-shake';
import { ApiError } from '@/lib/api';
import { AuthService } from '@/services/auth.service';

type Errors = { token?: string; password?: string; confirmation?: string };

function extractToken(value: string) {
  const input = value.trim();
  const match = input.match(/[?&]token=([^&#]+)/i);
  if (!match) return input;
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' '));
  } catch {
    return match[1];
  }
}

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const routeToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const [token, setToken] = useState(routeToken ?? '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const insets = useSafeAreaInsets();
  const { style: shakeStyle, shake } = useShake();
  const enter = (index: number) => rise(index * 80);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/auth');
  }

  async function submit() {
    if (submitting) return;
    const next: Errors = {};
    if (!token.trim()) next.token = 'Tempelkan link atau token dari email.';
    if (password.length < 8) next.password = 'Kata sandi minimal 8 karakter.';
    if (password !== confirmation) next.confirmation = 'Konfirmasi kata sandi belum sama.';
    setErrors(next);
    setServerError(undefined);
    if (Object.keys(next).length) {
      shake();
      return;
    }

    setSubmitting(true);
    try {
      await AuthService.confirmPasswordReset(extractToken(token), password);
      setComplete(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fieldErrors.newPassword) {
          setErrors((current) => ({ ...current, password: error.fieldErrors.newPassword }));
        }
        setServerError(error.message);
      } else {
        setServerError('Terjadi kesalahan. Coba lagi.');
      }
      shake();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="flex-1 overflow-hidden bg-page">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute -right-16 -top-10 h-56 w-56 rounded-full bg-accent-soft" />
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}
          contentContainerClassName="px-6">
          <Animated.View entering={enter(0)} className="h-11 flex-row items-center justify-between">
            <PressableScale onPress={goBack} accessibilityLabel="Kembali" accessibilityRole="button"
              className="h-11 w-11 items-center justify-center rounded-full bg-card">
              <Icon name="arrow_back" size={20} />
            </PressableScale>
            <Text className="text-base font-extrabold tracking-tight text-fg">Tixo</Text>
            <View className="h-11 w-11" />
          </Animated.View>

          <Animated.View key={complete ? 'success-icon' : 'form-icon'} entering={enter(1)}
            className="mt-10 h-16 w-16 items-center justify-center rounded-3xl bg-accent-soft">
            <Icon name={complete ? 'check' : 'lock_reset'} size={30} color={T.accent} />
          </Animated.View>
          <Animated.View key={complete ? 'success-title' : 'form-title'} entering={enter(2)} className="mt-7">
            <Text className="text-[32px] font-extrabold leading-[38px] tracking-tight text-fg">
              {complete ? 'Kata sandi\nberhasil diubah.' : 'Buat kata sandi\nbaru.'}
            </Text>
            <Text className="mt-3 text-[15px] leading-5 text-muted">
              {complete ? 'Sekarang kamu bisa masuk dengan kata sandi yang baru.' :
                'Tempelkan link reset dari email atau token yang ada setelah “?token=”.'}
            </Text>
          </Animated.View>

          {complete ? (
            <Animated.View entering={enter(3)}>
              <PressableScale onPress={() => router.replace({ pathname: '/auth', params: { mode: 'login' } })}
                accessibilityRole="button" className="mt-8 h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-accent">
                <Text className="text-base font-bold text-on-accent">Masuk ke akun</Text>
                <Icon name="arrow_forward" size={20} color={T.onAccent} />
              </PressableScale>
            </Animated.View>
          ) : (
            <Animated.View entering={enter(3)} style={shakeStyle} className="mt-7 gap-4">
              <Field label="Link reset atau token" icon="link" value={token}
                onChangeText={(value) => { setToken(value); setErrors((current) => ({ ...current, token: undefined })); }}
                error={errors.token} placeholder="Tempel link atau token dari email" maxLength={2048}
                autoCapitalize="none" autoCorrect={false} accessibilityLabel="Link reset atau token" />

              <Field label="Kata sandi baru" icon="lock" value={password}
                onChangeText={(value) => { setPassword(value); setErrors((current) => ({ ...current, password: undefined })); }}
                onSubmitEditing={submit} returnKeyType="next" error={errors.password} placeholder="Minimal 8 karakter"
                maxLength={72} secureTextEntry={!showPassword} autoComplete="new-password" accessibilityLabel="Kata sandi baru"
                right={<PressableScale onPress={() => setShowPassword((value) => !value)}
                  accessibilityLabel={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  accessibilityRole="button" className="h-12 w-12 items-center justify-center">
                  <Icon name={showPassword ? 'visibility' : 'visibility_off'} size={20} color={T.muted} />
                </PressableScale>} />

              <Field label="Ulangi kata sandi baru" icon="lock" value={confirmation}
                onChangeText={(value) => { setConfirmation(value); setErrors((current) => ({ ...current, confirmation: undefined })); }}
                onSubmitEditing={submit} returnKeyType="done" error={errors.confirmation}
                placeholder="Ketik ulang kata sandi" maxLength={72} secureTextEntry={!showConfirmation}
                autoComplete="new-password" accessibilityLabel="Ulangi kata sandi baru"
                right={<PressableScale onPress={() => setShowConfirmation((value) => !value)}
                  accessibilityLabel={showConfirmation ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'}
                  accessibilityRole="button" className="h-12 w-12 items-center justify-center">
                  <Icon name={showConfirmation ? 'visibility' : 'visibility_off'} size={20} color={T.muted} />
                </PressableScale>} />

              {serverError && <Animated.View entering={FadeInDown.duration(360).easing(EASE_OUT)}
                exiting={FadeOut.duration(160)} layout={smoothLayout} className="rounded-2xl bg-red-500/10 px-4 py-3">
                <Text className="text-[13px] font-medium leading-5 text-red-400">{serverError}</Text>
              </Animated.View>}
              <Animated.View layout={smoothLayout}>
                <PressableScale onPress={submit} disabled={submitting} accessibilityRole="button"
                  accessibilityState={{ busy: submitting, disabled: submitting }}
                  style={{ opacity: submitting ? 0.7 : 1 }}
                  className="mt-3 h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-accent">
                  {submitting ? <ActivityIndicator color={T.onAccent} /> : <>
                    <Text className="text-base font-bold text-on-accent">Simpan kata sandi baru</Text>
                    <Icon name="arrow_forward" size={20} color={T.onAccent} />
                  </>}
                </PressableScale>
              </Animated.View>
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
