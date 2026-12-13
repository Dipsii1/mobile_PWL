import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, type ImageSourcePropType, Linking, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDialog } from '@/components/tixo/dialog';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Icon } from '@/components/tixo/icon';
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
import type { CartItem, PaymentMethod, PaymentResult } from '@/types/order.types';

type OrderUpdatedEvent = { order_number: string; order_status: string };

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className={strong ? 'flex-1 text-base font-extrabold text-fg' : 'flex-1 text-sm text-muted'}>{label}</Text>
      <Text className={strong ? 'text-base font-extrabold text-glow' : 'text-sm font-semibold text-fg'}>{value}</Text>
    </View>
  );
}

// Logo bank/e-wallet memakai warna asli (banyak yang bertulisan hitam), jadi perlu alas putih di tema gelap.
function PaymentLogo({ source }: { source: ImageSourcePropType }) {
  return (
    <View className="h-10 w-16 items-center justify-center rounded-lg px-1.5" style={{ backgroundColor: '#FFFFFF' }}>
      <Image source={source} accessibilityIgnoresInvertColors resizeMode="contain" style={{ width: '100%', height: 24 }} />
    </View>
  );
}

function formatCountdown(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function PaymentScreen() {
  const params = useLocalSearchParams<{ id: string; selection?: string }>();
  const insets = useSafeAreaInsets();
  const { data: event, error, isLoading, reload } = useEventDetail(params.id);
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const selection = parseSelection(params.selection);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [payment, setPayment] = useState<PaymentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // Order yang sudah dibuat; dipakai ulang bila transaksi gagal dibuat agar coba lagi tidak membuat order kedua.
  const orderId = useRef<string | null>(null);
  const finished = useRef(false);

  const lines = (event?.ticketTypes ?? [])
    .map((ticket) => {
      const key = String(ticket.id);
      const seats = selection?.seats.filter((seat) => seat.ticketTypeId === key) ?? [];
      return { ticket, seats, quantity: seats.length || (selection?.quantities[key] ?? 0) };
    })
    .filter((line) => line.quantity > 0);
  const totals = calculateTotals(lines.reduce((sum, line) => sum + Number(line.ticket.price) * line.quantity, 0));
  const chosen = PAYMENT_METHODS.find((item) => item.value === (payment?.payment_method ?? method));
  const timeLeft = payment?.expired_at ? Math.max(0, Date.parse(payment.expired_at) - now) : null;

  useEffect(() => {
    if (!payment) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [payment]);

  // Setelah transaksi dibuat, keluar dari layar ini perlu konfirmasi (termasuk tombol back Android).
  const confirmLeave = useCallback(() => {
    dialog.show({
      icon: 'receipt_long',
      title: 'Tinggalkan pembayaran?',
      message: 'Pesanan tetap aktif sampai waktunya habis, tapi instruksi bayar ini tidak bisa dibuka lagi dari aplikasi.',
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
          label: 'Lihat tiket',
          onPress: () => {
            router.dismissAll();
            router.navigate('/tickets');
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

  async function submit(chosenMethod: PaymentMethod, items?: CartItem[]) {
    if (!selection) return;
    setBusy(true);
    try {
      if (!orderId.current) {
        // Isi keranjang hanya untuk percobaan pertama; bila withAuth mengulang setelah refresh token, keranjang diambil ulang.
        let cached = items;
        const order = await withAuth((token) => {
          const known = cached;
          cached = undefined;
          return OrderService.prepareAndCheckout(
            token,
            { quantities: selection.quantities, seatMapId: selection.seatMapId, seatIds: selection.seats.map((seat) => seat.id) },
            known,
          );
        });
        orderId.current = order.id;
      }
      const created = orderId.current;
      setPayment(await withAuth((token) => OrderService.pay(token, created, chosenMethod)));
    } catch (err) {
      // Order kedaluwarsa/tidak bisa dibayar: lupakan agar percobaan berikutnya checkout ulang.
      if (err instanceof ApiError && err.status === 409) orderId.current = null;
      showError('Gagal membuat pembayaran', err);
    } finally {
      setBusy(false);
    }
  }

  // Keranjang dipakai bersama dengan web; minta izin sebelum menghapus tiket acara lain.
  async function pay() {
    if (!method) return;
    if (orderId.current) return submit(method);
    setBusy(true);
    let items: CartItem[];
    try {
      items = (await withAuth(OrderService.getCart)).items;
    } catch (err) {
      setBusy(false);
      showError('Gagal membuat pembayaran', err);
      return;
    }
    const ours = new Set(lines.map(({ ticket }) => String(ticket.id)));
    const others = items.filter((item) => !ours.has(String(item.ticket_type_id)));
    if (!others.length) return submit(method, items);
    setBusy(false);
    dialog.show({
      title: 'Keranjang berisi acara lain',
      message: `Ada ${others.length} jenis tiket acara lain di keranjang kamu. Checkout membayar seluruh isi keranjang, jadi tiket itu akan dihapus dulu.`,
      icon: 'shopping_cart',
      actions: [
        { label: 'Batal', style: 'cancel' },
        // Tidak di-await: dialog langsung tertutup, loading tampil di tombol Bayar.
        { label: 'Hapus & lanjut', style: 'destructive', onPress: () => void submit(method, items) },
      ],
    });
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

          {!selection && <EventFeedState message="Pilihan tiket tidak valid. Kembali dan pilih tiket lagi." />}
          {selection && isLoading && <EventFeedState isLoading message="Memuat pesanan…" />}
          {selection && error && <EventFeedState message={error} onRetry={reload} />}

          {selection && event && !payment && (
            <>
              <Animated.View entering={rise()} className="gap-1 rounded-2xl border border-line bg-card p-4">
                <Text className="text-base font-extrabold text-fg">{event.title}</Text>
                <Text className="text-sm text-muted">
                  {formatEventDate(event.start_at)} · {formatEventTime(event.start_at)}
                </Text>
                <Text className="text-sm text-muted">
                  {[event.venue?.name, event.venue?.city?.name].filter(Boolean).join(', ') || 'Lokasi menyusul'}
                </Text>
              </Animated.View>

              <Animated.View entering={rise(70)} className="gap-3">
                <Text accessibilityRole="header" className="text-lg font-extrabold text-fg">Ringkasan pesanan</Text>
                <View className="gap-3 rounded-2xl border border-line bg-card p-4">
                  {lines.map(({ ticket, seats, quantity }) => (
                    <View key={ticket.id} className="gap-0.5">
                      <PriceRow label={`${ticket.name} × ${quantity}`} value={formatRupiah(Number(ticket.price) * quantity)} />
                      {seats.length > 0 && (
                        <Text className="text-xs text-muted">Kursi {seats.map((seat) => seat.label).join(', ')}</Text>
                      )}
                    </View>
                  ))}
                  <View className="h-px bg-line" />
                  <PriceRow label="Subtotal" value={formatRupiah(totals.subtotal)} />
                  <PriceRow label="Biaya layanan" value={formatRupiah(totals.serviceFee)} />
                  <View className="h-px bg-line" />
                  <PriceRow label="Total bayar" value={formatRupiah(totals.total)} strong />
                </View>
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
                        disabled={busy}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active, disabled: busy }}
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

      {selection && event && (
        <View
          className="absolute bottom-0 left-0 right-0 border-t border-line bg-page"
          style={{ paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }}>
          <View className="w-full max-w-[640px] flex-row items-center gap-4 self-center pt-3">
            <View className="flex-1">
              <Text className="text-xs text-muted">{payment ? 'Sudah transfer?' : 'Total bayar'}</Text>
              <Text className="text-lg font-extrabold text-fg">
                {formatRupiah(payment ? payment.gross_amount : totals.total)}
              </Text>
            </View>
            <PressableScale
              onPress={payment ? checkStatus : pay}
              disabled={busy || (!payment && !method)}
              accessibilityRole="button"
              accessibilityState={{ busy, disabled: !payment && !method }}
              style={{ opacity: !payment && !method ? 0.5 : 1 }}
              className="h-12 min-w-[132px] flex-row items-center justify-center gap-2 rounded-full bg-accent px-5">
              {busy ? (
                <ActivityIndicator color={T.onAccent} />
              ) : (
                <>
                  <Icon name={payment ? 'task_alt' : 'payments'} size={20} color={T.onAccent} />
                  <Text className="font-extrabold text-on-accent">{payment ? 'Saya sudah bayar' : 'Bayar'}</Text>
                </>
              )}
            </PressableScale>
          </View>
        </View>
      )}
    </View>
  );
}
