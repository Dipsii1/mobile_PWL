import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDialog } from '@/components/tixo/dialog';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { SeatMapView } from '@/components/tixo/seat-map-view';
import { rise, T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import { useEventDetail, useSeatMap } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { formatEventDate, formatEventTime, formatTicketPrice } from '@/lib/event';
import { calculateTotals, maxQty } from '@/lib/order';
import { formatRupiah } from '@/services/event.service';
import { OrderService } from '@/services/order.service';
import type { BackendTicketType, SeatMapSeat, SeatStatus } from '@/types/event.types';
import type { CartItem } from '@/types/order.types';

// Batas backend per sekali hold kursi (reserveSeatsSchema).
const MAX_SEATS = 20;

type SeatStatusEvent = { seat_map_id: string; seats: { id: string; status: SeatStatus }[] };
type OrderUpdatedEvent = { order_number: string; order_status: string };

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className={strong ? 'flex-1 text-base font-extrabold text-fg' : 'flex-1 text-sm text-muted'}>{label}</Text>
      <Text className={strong ? 'text-base font-extrabold text-glow' : 'text-sm font-semibold text-fg'}>{value}</Text>
    </View>
  );
}

export default function CheckoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { data: event, error, isLoading, reload } = useEventDetail(id);
  const { data: seatMapData, error: seatError, isLoading: seatLoading, reload: reloadSeats } = useSeatMap(id);
  const { user, withAuth } = useAuth();
  const isBuyer = user?.role === 'buyer';
  const dialog = useDialog();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [seatIds, setSeatIds] = useState<string[]>([]);
  // Status kursi terbaru dari socket, menimpa data denah yang dimuat.
  const [liveStatus, setLiveStatus] = useState<Record<string, SeatStatus>>({});
  const [pendingOrder, setPendingOrder] = useState<string | null>(null);
  // Order yang sudah lunas lewat socket, agar dialog "Selesaikan pembayaran" tidak menimpanya.
  const paidOrder = useRef<string | null>(null);
  // Order hasil checkout yang transaksinya belum terbuat; dipakai ulang agar coba lagi tidak membuat order kedua.
  const unpaidOrder = useRef<{ id: string; key: string } | null>(null);
  const [paying, setPaying] = useState(false);

  const tickets = event?.ticketTypes ?? [];
  const seatMap = seatMapData && {
    ...seatMapData,
    seats: seatMapData.seats.map((seat) => (liveStatus[seat.id] ? { ...seat, status: liveStatus[seat.id] } : seat)),
  };
  const seatedTypes = new Set((seatMap?.seats ?? []).map((seat) => String(seat.ticket_type_id ?? '')).filter(Boolean));
  const standingTickets = tickets.filter((ticket) => !seatedTypes.has(String(ticket.id)));
  const chosenSeats =(seatMap?.seats ?? []).filter((seat) => seatIds.includes(seat.id));
  const seatsOfType = (ticket: BackendTicketType) => chosenSeats.filter((seat) => String(seat.ticket_type_id) === String(ticket.id));

  // Baris rincian: tiket berdiri dari qty, tiket berkursi dari kursi yang dipilih.
  const lines = tickets
    .map((ticket) => {
      const seats = seatsOfType(ticket);
      const quantity = seatedTypes.has(String(ticket.id)) ? seats.length : (qty[String(ticket.id)] ?? 0);
      return { ticket, seats, quantity };
    })
    .filter((line) => line.quantity > 0);
  // Tanpa denah, tiket berkursi tidak dikenali; bayar ditahan sampai denah termuat.
  const seatsReady = !seatLoading && !seatError;
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totals = calculateTotals(lines.reduce((sum, line) => sum + Number(line.ticket.price) * line.quantity, 0));

  useSocketEvent<SeatStatusEvent>('seat:status-changed', (data) => {
    if (!seatMapData || String(data.seat_map_id) !== String(seatMapData.id)) return;
    setLiveStatus((current) => ({ ...current, ...Object.fromEntries(data.seats.map((seat) => [String(seat.id), seat.status])) }));
    // Kursi yang diambil orang lain dilepas dari pilihan.
    const taken = new Set(data.seats.filter((seat) => seat.status !== 'available').map((seat) => String(seat.id)));
    if (!paying) setSeatIds((current) => current.filter((seatId) => !taken.has(seatId)));
  });

  // Dipanggil dari socket atau dari sync setelah browser Snap ditutup; yang lebih dulu menang.
  function showPaid(orderNumber: string) {
    if (paidOrder.current === orderNumber) return;
    paidOrder.current = orderNumber;
    setPendingOrder(null);
    dialog.show({
      title: 'Pembayaran berhasil',
      message: 'Tiket kamu sudah terbit. Cek di tab Tiket.',
      tone: 'success',
      dismissable: false,
      actions: [{ label: 'Lihat tiket', onPress: () => router.replace('/tickets') }],
    });
  }

  useSocketEvent<OrderUpdatedEvent>('order:updated', (data) => {
    if (data.order_number !== pendingOrder) return;
    if (data.order_status === 'paid') {
      showPaid(data.order_number);
    } else if (['expired', 'cancelled'].includes(data.order_status)) {
      setPendingOrder(null);
      dialog.show({ title: 'Pesanan dibatalkan', message: 'Pembayaran tidak selesai. Kamu bisa pesan lagi.', tone: 'danger' });
      reloadSeats();
    }
  });

  function changeQty(ticket: BackendTicketType, delta: number) {
    const key = String(ticket.id);
    setQty((current) => ({ ...current, [key]: Math.max(0, Math.min(maxQty(ticket), (current[key] ?? 0) + delta)) }));
  }

  function toggleSeat(seat: SeatMapSeat) {
    if (seatIds.includes(seat.id)) {
      setSeatIds((current) => current.filter((seatId) => seatId !== seat.id));
      return;
    }
    const ticket = tickets.find((item) => String(item.id) === String(seat.ticket_type_id));
    if (!ticket || maxQty(ticket) === 0) {
      dialog.show({ title: 'Kursi tidak dijual', message: 'Tiket untuk kursi ini sedang tidak tersedia.' });
      return;
    }
    const limit = Math.min(ticket.max_purchase ?? 5, maxQty(ticket));
    if (seatsOfType(ticket).length >= limit) {
      dialog.show({ title: 'Batas kursi tercapai', message: `Maksimal ${limit} kursi untuk ${ticket.name}.` });
      return;
    }
    if (seatIds.length >= MAX_SEATS) {
      dialog.show({ title: 'Batas kursi tercapai', message: `Maksimal ${MAX_SEATS} kursi dalam satu pesanan.` });
      return;
    }
    setSeatIds((current) => [...current, seat.id]);
  }

  function showError(err: unknown) {
    dialog.show({
      title: 'Gagal membeli tiket',
      message: err instanceof Error ? err.message : 'Terjadi kesalahan. Coba lagi.',
      tone: 'danger',
    });
  }

  async function submit(items?: CartItem[]) {
    setPaying(true);
    try {
      const quantities = Object.fromEntries(Object.entries(qty).filter(([ticketId]) => !seatedTypes.has(ticketId) && qty[ticketId] > 0));
      const key = JSON.stringify([quantities, [...seatIds].sort()]);
      // withAuth per langkah: refresh token hanya mengulang langkah yang gagal, bukan membuat order baru.
      let orderId = unpaidOrder.current?.key === key ? unpaidOrder.current.id : null;
      if (!orderId) {
        // Isi keranjang hanya untuk percobaan pertama; bila withAuth mengulang, keranjang diambil ulang.
        let cached = items;
        const order = await withAuth((token) => {
          const known = cached;
          cached = undefined;
          return OrderService.prepareAndCheckout(token, { quantities, seatMapId: seatMapData?.id, seatIds }, known);
        });
        orderId = order.id;
        unpaidOrder.current = { id: order.id, key };
      }
      const payment = await withAuth((token) => OrderService.pay(token, orderId));
      unpaidOrder.current = null;
      if (!payment.redirect_url) throw new Error('Link pembayaran belum tersedia. Coba lagi sebentar.');
      setQty({});
      setSeatIds([]);
      setPendingOrder(payment.order_number);
      await WebBrowser.openBrowserAsync(payment.redirect_url);
      if (paidOrder.current === payment.order_number) return;
      // Notifikasi Midtrans bisa tidak sampai ke backend; tanya statusnya langsung. Gagal sync tidak menggagalkan pembelian.
      const status = await withAuth((token) => OrderService.syncPayment(token, orderId)).catch(() => null);
      if (status?.order_status === 'paid') {
        showPaid(payment.order_number);
        return;
      }
      if (paidOrder.current === payment.order_number) return;
      dialog.show({
        title: 'Selesaikan pembayaran',
        message: 'Tiket muncul di tab Tiket setelah pembayaran berhasil. Pesanan batal otomatis kalau belum dibayar dalam 15 menit.',
        icon: 'receipt_long',
        actions: [{ label: 'Lihat tiket', onPress: () => router.replace('/tickets') }],
      });
    } catch (err) {
      // Order kedaluwarsa/tidak bisa dibayar: lupakan agar percobaan berikutnya checkout ulang.
      if (err instanceof ApiError && err.status === 409) unpaidOrder.current = null;
      showError(err);
      // Denah dimuat ulang agar kursi yang gagal ditahan terlihat statusnya.
      if (seatIds.length) {
        setLiveStatus({});
        reloadSeats();
      }
    } finally {
      setPaying(false);
    }
  }

  // Keranjang dipakai bersama dengan web; minta izin sebelum menghapus tiket acara lain.
  async function pay() {
    setPaying(true);
    let items: CartItem[];
    let others: CartItem[];
    try {
      items = (await withAuth(OrderService.getCart)).items;
      const ours = new Set(tickets.map((ticket) => String(ticket.id)));
      others = items.filter((item) => !ours.has(String(item.ticket_type_id)));
    } catch (err) {
      setPaying(false);
      showError(err);
      return;
    }
    if (!others.length) return submit(items);
    setPaying(false);
    dialog.show({
      title: 'Keranjang berisi acara lain',
      message: `Ada ${others.length} jenis tiket acara lain di keranjang kamu. Checkout membayar seluruh isi keranjang, jadi tiket itu akan dihapus dulu.`,
      icon: 'shopping_cart',
      actions: [
        { label: 'Batal', style: 'cancel' },
        // Tidak di-await: dialog langsung tertutup, loading tampil di tombol Bayar.
        { label: 'Hapus & lanjut', style: 'destructive', onPress: () => void submit(items) },
      ],
    });
  }

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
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
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
              className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
              <Icon name="arrow_back" size={23} />
            </PressableScale>
            <Text accessibilityRole="header" className="text-2xl font-extrabold text-fg">Beli tiket</Text>
          </View>

          {isLoading && <EventFeedState isLoading message="Memuat tiket…" />}
          {error && <EventFeedState message={error} onRetry={reload} />}

          {event && (
            <>
              <Animated.View entering={rise()} className="gap-1 rounded-2xl border border-line bg-card p-4">
                <Text className="text-base font-extrabold text-fg">{event.title}</Text>
                <Text className="text-sm text-muted">
                  {formatEventDate(event.start_at)} · {formatEventTime(event.start_at)}
                </Text>
                <Text className="text-sm text-muted">{[event.venue?.name, event.venue?.city?.name].filter(Boolean).join(', ') || 'Lokasi menyusul'}</Text>
              </Animated.View>

              {/* Tiket berkursi dipilih lewat denah, jadi hanya tiket tanpa kursi yang tampil di sini. */}
              {(standingTickets.length > 0 || !tickets.length) && (
              <Animated.View entering={rise(70)} className="gap-3">
                <Text accessibilityRole="header" className="text-lg font-extrabold text-fg">Pilih tiket</Text>
                {standingTickets.map((ticket) => {
                  const value = qty[String(ticket.id)] ?? 0;
                  const max = maxQty(ticket);
                  return (
                    <View key={ticket.id} className="flex-row items-center gap-3 rounded-2xl border border-line bg-card p-4">
                      <View className="flex-1 gap-1">
                        <Text className="font-bold text-fg">{ticket.name}</Text>
                        {!!ticket.description && <Text className="text-sm text-muted">{ticket.description}</Text>}
                        <Text className="text-sm font-bold text-glow">{formatTicketPrice(ticket)}</Text>
                        {max > 0 && <Text className="text-xs text-muted">Maks. {max} tiket</Text>}
                      </View>
                      {max === 0 ? (
                        <Text className="text-sm font-bold text-muted">Habis</Text>
                      ) : (
                        <View className="flex-row items-center gap-2">
                          <PressableScale
                            onPress={() => changeQty(ticket, -1)}
                            disabled={value === 0}
                            accessibilityRole="button"
                            accessibilityLabel={`Kurangi ${ticket.name}`}
                            style={{ opacity: value === 0 ? 0.4 : 1 }}
                            className="h-11 w-11 items-center justify-center rounded-full border border-line">
                            <Icon name="remove" size={20} />
                          </PressableScale>
                          <Text accessibilityLabel={`${value} tiket ${ticket.name}`} className="w-6 text-center text-base font-extrabold text-fg">{value}</Text>
                          <PressableScale
                            onPress={() => changeQty(ticket, 1)}
                            disabled={value >= max}
                            accessibilityRole="button"
                            accessibilityLabel={`Tambah ${ticket.name}`}
                            style={{ opacity: value >= max ? 0.4 : 1 }}
                            className="h-11 w-11 items-center justify-center rounded-full bg-accent">
                            <Icon name="add" size={20} color={T.onAccent} />
                          </PressableScale>
                        </View>
                      )}
                    </View>
                  );
                })}
                {!tickets.length && <Text className="text-sm text-muted">Info tiket segera hadir.</Text>}
              </Animated.View>
              )}

              {!seatsReady && (
                <EventFeedState
                  isLoading={seatLoading}
                  message={seatError ?? 'Memuat denah kursi…'}
                  onRetry={seatError ? reloadSeats : undefined}
                />
              )}

              {seatMap && seatedTypes.size > 0 && (
                <Animated.View entering={rise(110)} className="gap-3">
                  <Text accessibilityRole="header" className="text-lg font-extrabold text-fg">Pilih kursi</Text>
                  <Text className="text-sm text-muted">Ketuk kursi oranye untuk memilih, geser denah ke samping bila perlu.</Text>
                  <SeatMapView map={seatMap} selected={seatIds} onToggleSeat={toggleSeat} />
                  {chosenSeats.length > 0 && (
                    <View className="flex-row flex-wrap gap-2">
                      {chosenSeats.map((seat) => (
                        <PressableScale
                          key={seat.id}
                          onPress={() => toggleSeat(seat)}
                          accessibilityRole="button"
                          accessibilityLabel={`Batalkan kursi ${seat.label}`}
                          className="min-h-11 flex-row items-center gap-1 rounded-full border border-line bg-card pl-3 pr-2">
                          <Text className="text-sm font-bold text-fg">{seat.label}</Text>
                          <Icon name="close" size={16} color={T.muted} />
                        </PressableScale>
                      ))}
                    </View>
                  )}
                </Animated.View>
              )}

              <Animated.View entering={rise(140)} className="gap-3">
                <Text accessibilityRole="header" className="text-lg font-extrabold text-fg">Rincian harga</Text>
                <View className="gap-3 rounded-2xl border border-line bg-card p-4">
                  {count === 0 ? (
                    <Text className="text-sm text-muted">Pilih minimal satu tiket untuk melihat rincian harga.</Text>
                  ) : (
                    <>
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
                    </>
                  )}
                </View>
              </Animated.View>
            </>
          )}
        </View>
      </ScrollView>

      {event && (
        <View
          className="absolute bottom-0 left-0 right-0 border-t border-line bg-page"
          style={{ paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }}>
          <View className="w-full max-w-[640px] flex-row items-center gap-4 self-center pt-3">
            <View className="flex-1">
              <Text className="text-xs text-muted">{count ? `Total · ${count} tiket` : 'Belum ada tiket dipilih'}</Text>
              <Text className="text-lg font-extrabold text-fg">{formatRupiah(count ? totals.total : 0)}</Text>
            </View>
            {!isBuyer ? (
              <Text className="max-w-[160px] text-right text-sm text-muted">Pembelian hanya untuk akun pembeli</Text>
            ) : (
            <PressableScale
              onPress={pay}
              disabled={paying || count === 0 || !seatsReady}
              accessibilityRole="button"
              accessibilityState={{ busy: paying, disabled: count === 0 || !seatsReady }}
              style={{ opacity: count === 0 || !seatsReady ? 0.5 : 1 }}
              className="h-12 min-w-[132px] flex-row items-center justify-center gap-2 rounded-full bg-accent px-5">
              {paying ? (
                <ActivityIndicator color={T.onAccent} />
              ) : (
                <>
                  <Icon name="payments" size={20} color={T.onAccent} />
                  <Text className="font-extrabold text-on-accent">Bayar</Text>
                </>
              )}
            </PressableScale>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
