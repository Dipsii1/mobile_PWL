import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Linking, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDialog } from '@/components/tixo/dialog';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Field } from '@/components/tixo/field';
import { Icon } from '@/components/tixo/icon';
import { PaymentLogo } from '@/components/tixo/payment-logo';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { rise, T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { useEventDetail } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { ApiError } from '@/lib/api';
import { formatEventDate, formatEventTime } from '@/lib/event';
import { calculateTotals, parseSelection, PAYMENT_METHODS } from '@/lib/order';
import { formatRupiah } from '@/services/event.service';
import { OrderService } from '@/services/order.service';
import type { PaymentMethod, PaymentResult } from '@/types/order.types';

type OrderUpdatedEvent = { order_number: string; order_status: string };

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className={strong ? 'flex-1 text-base font-extrabold text-fg' : 'flex-1 text-sm text-muted'}>{label}</Text>
      <Text className={strong ? 'text-base font-extrabold text-glow' : 'text-sm font-semibold text-fg'}>{value}</Text>
    </View>
  );
}

function formatCountdown(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function PaymentScreen() {
  const params = useLocalSearchParams<{
    id: string;
    selection?: string;
    orderId?: string;
    method?: string;
    holdExpiresAt?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { data: event, error, isLoading, reload } = useEventDetail(params.id);
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const selection = parseSelection(params.selection);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [checkoutCreated, setCheckoutCreated] = useState(false);
  const [payment, setPayment] = useState<PaymentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // Order yang sudah dibuat; dipakai ulang bila transaksi gagal dibuat agar coba lagi tidak membuat order kedua.
  const orderId = useRef<string | null>(null);
  const finished = useRef(false);
  // Lanjut bayar dari Daftar transaksi. Transaksi diambil ulang dari server (POST idempoten), bukan dari parameter rute,
  // agar deep link tidak bisa menampilkan nomor VA atau QR palsu.
  const resumeMethod = PAYMENT_METHODS.find((item) => item.value === params.method)?.value;
  const resumeOrderId = resumeMethod ? params.orderId : undefined;
  const [resumeError, setResumeError] = useState<string | null>(null);
  // Hold dari backend: kursi 5 menit, tiket tanpa kursi 15 menit (cartRules.lockMinutes).
  const [fallbackHoldUntil] = useState(() => Date.now() + (selection?.seats.length ? 5 : 15) * 60_000);
  const parsedHoldUntil = Date.parse(params.holdExpiresAt ?? '');
  const holdUntil = Number.isFinite(parsedHoldUntil) ? parsedHoldUntil : fallbackHoldUntil;
  const withAuthRef = useRef(withAuth);

  useEffect(() => {
    withAuthRef.current = withAuth;
  }, [withAuth]);

  // Keluar sebelum order dibuat: lepas kursi & kuota yang ditahan saat Lanjut.
  useEffect(() => {
    const held = parseSelection(params.selection);
    const order = orderId;
    const auth = withAuthRef;
    if (!held) return;
    return () => {
      if (order.current) return;
      const ids = [...new Set([...Object.keys(held.quantities), ...held.seats.map((seat) => seat.ticketTypeId)])];
      auth.current((token) => OrderService.releaseHold(token, ids)).catch(() => {});
    };
  }, [params.selection]);

  const lines = (event?.ticketTypes ?? [])
    .map((ticket) => {
      const key = String(ticket.id);
      const seats = selection?.seats.filter((seat) => seat.ticketTypeId === key) ?? [];
      return { ticket, seats, quantity: seats.length || (selection?.quantities[key] ?? 0) };
    })
    .filter((line) => line.quantity > 0);
  const totals = calculateTotals(lines.reduce((sum, line) => sum + Number(line.ticket.price) * line.quantity, 0));
  const appliedDiscount = payment ? Math.max(0, totals.total - payment.gross_amount) : 0;
  const chosen = PAYMENT_METHODS.find((item) => item.value === (payment?.payment_method ?? method));
  const timeLeft = payment?.expired_at ? Math.max(0, Date.parse(payment.expired_at) - now) : null;
  const holdExpired = !!selection && holdUntil <= now;

  useEffect(() => {
    if (!resumeOrderId || !resumeMethod) return;
    let active = true;
    withAuth((token) => OrderService.pay(token, resumeOrderId, resumeMethod))
      .then((result) => {
        if (active) setPayment(result);
      })
      .catch((err: unknown) => {
        if (active) setResumeError(err instanceof Error ? err.message : 'Gagal memuat pembayaran.');
      });
    return () => {
      active = false;
    };
  }, [resumeOrderId, resumeMethod, withAuth]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Setelah transaksi dibuat, keluar dari layar ini perlu konfirmasi (termasuk tombol back Android).
  const confirmLeave = useCallback(() => {
    dialog.show({
      icon: 'receipt_long',
      title: 'Tinggalkan pembayaran?',
      message: 'Pesanan tetap aktif sampai waktunya habis. Kamu bisa lanjut bayar dari Daftar transaksi di tab Tiket.',
      actions: [
        { label: 'Tetap di sini', style: 'cancel' },
        { label: 'Tinggalkan', style: 'destructive', onPress: () => router.dismissAll() },
      ],
    });
  }, [dialog]);

  useEffect(() => {
    if (!payment) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (finished.current) return false;
      confirmLeave();
      return true;
    });
    return () => sub.remove();
  }, [payment, confirmLeave]);

  // Dipanggil dari socket atau dari tombol "Saya sudah bayar"; yang lebih dulu menang.
  function showPaid() {
    if (finished.current) return;
    finished.current = true;
    dialog.show({
      title: 'Pembayaran berhasil',
      message: 'Tiket kamu sudah terbit. Cek di tab Tiket.',
      tone: 'success',
      dismissable: false,
      actions: [
        {
          label: 'Buka e-tiket',
          onPress: async () => {
            let ticketId: string | undefined;
            if (payment?.order_id) {
              try {
                const tickets = await withAuth(OrderService.getMyTickets);
                ticketId = tickets.data.find((ticket) => ticket.order.id === payment.order_id)?.id;
              } catch {
                // Jika daftar e-tiket belum bisa dimuat, arahkan ke tab Tiket untuk dicoba lagi.
              }
            }
            router.dismissAll();
            if (ticketId) router.navigate({ pathname: '/ticket/[id]', params: { id: ticketId } });
            else router.navigate('/tickets');
          },
        },
      ],
    });
  }

  function showClosed() {
    if (finished.current) return;
    finished.current = true;
    dialog.show({
      title: 'Pesanan dibatalkan',
      message: 'Pembayaran tidak selesai tepat waktu. Kamu bisa pesan lagi.',
      tone: 'danger',
      dismissable: false,
      actions: [{ label: 'Kembali', onPress: () => router.back() }],
    });
  }

  useSocketEvent<OrderUpdatedEvent>('order:updated', (data) => {
    if (!payment || data.order_number !== payment.order_number) return;
    if (data.order_status === 'paid') showPaid();
    else if (['expired', 'cancelled'].includes(data.order_status)) showClosed();
  });

  function showError(title: string, err: unknown) {
    dialog.show({ title, message: err instanceof Error ? err.message : 'Terjadi kesalahan. Coba lagi.', tone: 'danger' });
  }

  // Bayar: keranjang yang ditahan saat Lanjut diubah jadi order, lalu transaksi Midtrans dibuat.
  async function pay() {
    if (!method) return;
    const checkingOut = !orderId.current;
    setBusy(true);
    try {
      if (!orderId.current) {
        const createdOrder = await withAuth((token) => OrderService.checkout(token, voucherCode));
        orderId.current = createdOrder.id;
        setCheckoutCreated(true);
      }
      const created = orderId.current;
      setPayment(await withAuth((token) => OrderService.pay(token, created, method)));
    } catch (err) {
      const conflict = err instanceof ApiError && err.status === 409;
      // Order kedaluwarsa/tidak bisa dibayar: lupakan agar percobaan berikutnya checkout ulang.
      if (conflict) {
        orderId.current = null;
        setCheckoutCreated(false);
      }
      const voucherRejected = conflict && voucherCode.trim() && err instanceof Error && /voucher/i.test(err.message);
      // Hold kedaluwarsa atau tiket sudah tidak tersedia: pembeli perlu memilih ulang.
      if (voucherRejected) {
        showError('Voucher tidak dapat digunakan', err);
      } else if (conflict && checkingOut) {
        dialog.show({
          title: 'Tiket tidak lagi ditahan',
          message: err.message,
          tone: 'danger',
          dismissable: false,
          actions: [{ label: 'Pilih ulang', onPress: () => router.back() }],
        });
      } else {
        showError('Gagal membuat pembayaran', err);
      }
    } finally {
      setBusy(false);
    }
  }

  // Notifikasi Midtrans bisa tidak sampai ke backend; tanya statusnya langsung.
  async function checkStatus() {
    if (!payment) return;
    setBusy(true);
    try {
      const status = await withAuth((token) => OrderService.syncPayment(token, payment.order_id));
      if (status.order_status === 'paid') showPaid();
      else if (['expired', 'cancelled'].includes(status.order_status)) showClosed();
      else
        dialog.show({
          icon: 'hourglass_top',
          title: 'Pembayaran belum masuk',
          message: 'Kalau kamu sudah bayar, tunggu sebentar lalu cek lagi. Status juga diperbarui otomatis.',
        });
    } catch (err) {
      showError('Gagal mengecek pembayaran', err);
    } finally {
      setBusy(false);
    }
  }

  async function copyVa(value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(true);
  }

  function goBack() {
    if (payment && !finished.current) return confirmLeave();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      {/* Geser-kembali iOS melewati konfirmasi, jadi dimatikan setelah transaksi dibuat. */}
      <Stack.Screen options={{ gestureEnabled: !payment }} />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 120,
          paddingLeft: insets.left + 20,
          paddingRight: insets.right + 20,
        }}>
        <View className="w-full max-w-[640px] gap-4 self-center">
          <View className="flex-row items-center gap-3">
            <PressableScale
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
              className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
              <Icon name="arrow_back" size={23} />
            </PressableScale>
            <Text accessibilityRole="header" className="text-2xl font-extrabold text-fg">
              {payment ? 'Selesaikan pembayaran' : 'Pembayaran'}
            </Text>
          </View>

          {!selection && !resumeOrderId && <EventFeedState message="Pilihan tiket tidak valid. Kembali dan pilih tiket lagi." />}
          {!!resumeOrderId && !payment && (
            <EventFeedState isLoading={!resumeError} message={resumeError ?? 'Memuat pembayaran…'} />
          )}
          {selection && isLoading && <EventFeedState isLoading message="Memuat pesanan…" />}
          {selection && error && <EventFeedState message={error} onRetry={reload} />}

          {selection && event && !payment && (
            <>
              <View
                accessibilityLiveRegion="polite"
                className="flex-row items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3">
                <Icon name="timer" size={20} color={T.glow} />
                <Text className="flex-1 text-sm text-fg">
                  {holdUntil > now ? 'Tiket ditahan untuk kamu. Selesaikan sebelum waktu habis.' : 'Waktu tahan habis. Kembali untuk memilih ulang.'}
                </Text>
                <Text className="text-base font-extrabold text-glow">{formatCountdown(Math.max(0, holdUntil - now))}</Text>
              </View>

              <Animated.View entering={rise()} className="gap-1 rounded-2xl border border-line bg-card p-4">
                <Text className="text-base font-extrabold text-fg">{event.title}</Text>
                <Text className="text-sm text-muted">
                  {formatEventDate(event.start_at)} · {formatEventTime(event.start_at)}
                </Text>
                <Text className="text-sm text-muted">
                  {[event.venue?.name, event.venue?.city?.name].filter(Boolean).join(', ') || 'Lokasi menyusul'}
                </Text>
              </Animated.View>

              <Animated.View entering={rise(70)} className="gap-3 rounded-2xl border border-line bg-card p-4">
                <Text accessibilityRole="header" className="text-base font-extrabold text-fg">Rincian pembayaran</Text>
                {lines.map(({ ticket, seats, quantity }) => (
                  <View key={ticket.id} className="gap-1">
                    <View className="flex-row items-center justify-between gap-3">
                      <Text className="flex-1 text-sm text-muted">{ticket.name} × {quantity}</Text>
                      <Text className="text-sm font-semibold text-fg">
                        {formatRupiah(Number(ticket.price) * quantity)}
                      </Text>
                    </View>
                    {seats.length > 0 && (
                      <Text className="text-xs text-muted">Kursi: {seats.map((seat) => seat.label).join(', ')}</Text>
                    )}
                  </View>
                ))}
                <View className="h-px bg-line" />
                <PriceRow label="Subtotal tiket" value={formatRupiah(totals.subtotal)} />
                <PriceRow label="Biaya layanan" value={formatRupiah(totals.serviceFee)} />
                <PriceRow
                  label={voucherCode.trim() ? 'Total sebelum diskon' : 'Total'}
                  value={formatRupiah(totals.total)}
                  strong
                />
              </Animated.View>

              <Animated.View entering={rise(100)} className="gap-3 rounded-2xl border border-line bg-card p-4">
                <Text accessibilityRole="header" className="text-base font-extrabold text-fg">Punya kode voucher?</Text>
                <Field
                  label="Kode voucher"
                  icon="sell"
                  placeholder="Masukkan kode voucher"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={voucherCode}
                  onChangeText={setVoucherCode}
                  editable={!busy && !payment && !resumeOrderId && !checkoutCreated}
                  returnKeyType="done"
                />
                <Text className="text-xs leading-5 text-muted">
                  Voucher divalidasi saat kamu menekan Bayar. Diskon final ditampilkan setelah checkout berhasil.
                </Text>
              </Animated.View>

              <Animated.View entering={rise(140)} className="gap-3">
                <Text accessibilityRole="header" className="text-lg font-extrabold text-fg">Metode pembayaran</Text>
                <View accessibilityRole="radiogroup" className="gap-2">
                  {PAYMENT_METHODS.map((item) => {
                    const active = method === item.value;
                    return (
                      <PressableScale
                        key={item.value}
                        scaleTo={0.98}
                        onPress={() => setMethod(item.value)}
                        disabled={busy || holdExpired}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active, disabled: busy || holdExpired }}
                        accessibilityLabel={`${item.label}. ${item.hint}`}
                        style={{ borderColor: active ? T.accent : T.line }}
                        className="min-h-16 flex-row items-center gap-3 rounded-2xl border bg-card px-4 py-3">
                        <PaymentLogo source={item.logo} />
                        <View className="flex-1">
                          <Text className="font-bold text-fg">{item.label}</Text>
                          <Text className="text-xs text-muted">{item.hint}</Text>
                        </View>
                        <Icon
                          name={active ? 'radio_button_checked' : 'radio_button_unchecked'}
                          size={22}
                          color={active ? T.accent : T.muted}
                        />
                      </PressableScale>
                    );
                  })}
                </View>
              </Animated.View>
            </>
          )}

          {payment && (
            <>
              <Animated.View entering={rise()} className="gap-3 rounded-2xl border border-line bg-card p-4">
                <View className="flex-row items-center justify-between gap-3">
                  <Text className="text-sm text-muted">Bayar sebelum</Text>
                  <Text
                    accessibilityLabel={timeLeft ? `Sisa waktu ${formatCountdown(timeLeft)}` : 'Waktu bayar habis'}
                    className="text-lg font-extrabold text-glow">
                    {timeLeft === null ? '—' : timeLeft > 0 ? formatCountdown(timeLeft) : 'Waktu habis'}
                  </Text>
                </View>
                <View className="h-px bg-line" />
                <PriceRow label="Subtotal tiket" value={formatRupiah(totals.subtotal)} />
                <PriceRow label="Biaya layanan" value={formatRupiah(totals.serviceFee)} />
                {appliedDiscount > 0 && <PriceRow label="Diskon voucher" value={`−${formatRupiah(appliedDiscount)}`} />}
                <PriceRow label="Total bayar" value={formatRupiah(payment.gross_amount)} strong />
                <Text className="text-xs text-muted">No. pesanan {payment.order_number}</Text>
              </Animated.View>

              <Animated.View entering={rise(70)} className="items-center gap-4 rounded-2xl border border-line bg-card p-5">
                <View className="flex-row items-center gap-2 self-stretch">
                  {chosen ? <PaymentLogo source={chosen.logo} /> : <Icon name="payments" size={20} color={T.glow} />}
                  <Text className="flex-1 font-bold text-fg">{chosen?.label ?? 'Pembayaran'}</Text>
                </View>

                {!!payment.va_number && (
                  <View className="items-center gap-3 self-stretch">
                    <Text className="text-sm text-muted">Nomor Virtual Account</Text>
                    <Text selectable className="text-center text-2xl font-extrabold tracking-wider text-fg">
                      {payment.va_number}
                    </Text>
                    <PressableScale
                      onPress={() => copyVa(payment.va_number!)}
                      accessibilityRole="button"
                      accessibilityLabel="Salin nomor Virtual Account"
                      className="min-h-11 flex-row items-center gap-2 rounded-full bg-accent-soft px-4">
                      <Icon name={copied ? 'check' : 'content_copy'} size={18} color={T.glow} />
                      <Text className="text-sm font-bold text-glow">{copied ? 'Tersalin' : 'Salin nomor'}</Text>
                    </PressableScale>
                    <Text className="text-center text-xs leading-5 text-muted">
                      Transfer tepat {formatRupiah(payment.gross_amount)} ke nomor ini lewat m-banking, internet banking, atau ATM.
                    </Text>
                  </View>
                )}

                {!!payment.qr_url && (
                  <View className="items-center gap-3">
                    {/* Latar putih wajib: QR di atas latar gelap sering gagal dibaca scanner. */}
                    <View className="rounded-2xl p-3" style={{ backgroundColor: '#FFFFFF' }}>
                      <Image
                        source={{ uri: payment.qr_url }}
                        accessibilityLabel="Kode QR pembayaran"
                        style={{ width: 220, height: 220 }}
                        resizeMode="contain"
                      />
                    </View>
                    <Text className="text-center text-xs leading-5 text-muted">
                      Scan kode ini dengan aplikasi e-wallet atau m-banking yang mendukung QRIS.
                    </Text>
                  </View>
                )}

                {!!payment.deeplink_url && (
                  <PressableScale
                    onPress={() => Linking.openURL(payment.deeplink_url!)}
                    accessibilityRole="button"
                    className="h-12 flex-row items-center justify-center gap-2 self-stretch rounded-full bg-accent px-5">
                    <Icon name="open_in_new" size={20} color={T.onAccent} />
                    <Text className="font-extrabold text-on-accent">Buka GoPay</Text>
                  </PressableScale>
                )}
              </Animated.View>
            </>
          )}
        </View>
      </ScrollView>

      {(payment || (selection && event)) && (
        <View
          className="absolute bottom-0 left-0 right-0 border-t border-line bg-page"
          style={{ paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }}>
          <View className="w-full max-w-[640px] flex-row items-center gap-4 self-center pt-3">
            <View className="flex-1">
              <Text className="text-xs text-muted">
                {payment ? 'Sudah transfer?' : voucherCode.trim() ? 'Total sebelum diskon' : 'Total bayar'}
              </Text>
              <Text className="text-lg font-extrabold text-fg">
                {formatRupiah(payment ? payment.gross_amount : totals.total)}
              </Text>
            </View>
            <PressableScale
              onPress={payment ? checkStatus : holdExpired ? () => router.back() : pay}
              disabled={busy || (!payment && !holdExpired && !method)}
              accessibilityRole="button"
              accessibilityState={{ busy, disabled: busy || (!payment && !holdExpired && !method) }}
              style={{ opacity: busy || (!payment && !holdExpired && !method) ? 0.5 : 1 }}
              className="h-12 min-w-[132px] flex-row items-center justify-center gap-2 rounded-full bg-accent px-5">
              {busy ? (
                <ActivityIndicator color={T.onAccent} />
              ) : (
                <>
                  <Icon name={payment ? 'task_alt' : holdExpired ? 'refresh' : 'payments'} size={20} color={T.onAccent} />
                  <Text className="font-extrabold text-on-accent">
                    {payment ? 'Saya sudah bayar' : holdExpired ? 'Pilih ulang' : 'Bayar'}
                  </Text>
                </>
              )}
            </PressableScale>
          </View>
        </View>
      )}
    </View>
  );
}
