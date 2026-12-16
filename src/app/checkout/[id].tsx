import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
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
import { useEventDetail, useSeatMap } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { formatEventDate, formatEventTime, formatTicketPrice } from '@/lib/event';
import { maxQty, type Selection } from '@/lib/order';
import { formatRupiah } from '@/services/event.service';
import { OrderService } from '@/services/order.service';
import type { BackendTicketType, SeatMapSeat, SeatStatus } from '@/types/event.types';
import type { CartItem } from '@/types/order.types';

// Batas backend per sekali hold kursi (reserveSeatsSchema).
const MAX_SEATS = 20;

type SeatStatusEvent = { seat_map_id: string; seats: { id: string; status: SeatStatus }[] };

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
  const [holding, setHolding] = useState(false);
  // Kursi yang sedang kita tahan sendiri: siaran "held" untuk kursi ini tidak boleh menghapusnya dari pilihan.
  const ownHold = useRef(new Set<string>());

  // Kembali dari layar pembayaran: hold sudah dilepas, kursi lain boleh mengambilnya lagi.
  useFocusEffect(
    useCallback(() => {
      ownHold.current = new Set();
    }, []),
  );

  const tickets = event?.ticketTypes ?? [];
  const seatMap = seatMapData && {
    ...seatMapData,
    seats: seatMapData.seats.map((seat) => (liveStatus[seat.id] ? { ...seat, status: liveStatus[seat.id] } : seat)),
  };
  const seatedTypes = new Set((seatMap?.seats ?? []).map((seat) => String(seat.ticket_type_id ?? '')).filter(Boolean));
  const standingTickets = tickets.filter((ticket) => !seatedTypes.has(String(ticket.id)));
  const chosenSeats = (seatMap?.seats ?? []).filter((seat) => seatIds.includes(seat.id));
  const seatsOfType = (ticket: BackendTicketType) => chosenSeats.filter((seat) => String(seat.ticket_type_id) === String(ticket.id));

  // Tiket berdiri dari qty, tiket berkursi dari kursi yang dipilih.
  const quantityOf = (ticket: BackendTicketType) =>
    seatedTypes.has(String(ticket.id)) ? seatsOfType(ticket).length : (qty[String(ticket.id)] ?? 0);
  const count = tickets.reduce((sum, ticket) => sum + quantityOf(ticket), 0);
  // Biaya layanan baru ditambahkan di layar pembayaran.
  const subtotal = tickets.reduce((sum, ticket) => sum + Number(ticket.price) * quantityOf(ticket), 0);
  // Tanpa denah, tiket berkursi tidak dikenali; lanjut ditahan sampai denah termuat.
  const seatsReady = !seatLoading && !seatError;

  useSocketEvent<SeatStatusEvent>('seat:status-changed', (data) => {
    if (!seatMapData || String(data.seat_map_id) !== String(seatMapData.id)) return;
    setLiveStatus((current) => ({ ...current, ...Object.fromEntries(data.seats.map((seat) => [String(seat.id), seat.status])) }));
    // Kursi yang diambil orang lain dilepas dari pilihan.
    const taken = new Set(
      data.seats.filter((seat) => seat.status !== 'available' && !ownHold.current.has(String(seat.id))).map((seat) => String(seat.id)),
    );
    setSeatIds((current) => current.filter((seatId) => !taken.has(seatId)));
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
    const limit = maxQty(ticket);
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
      title: 'Gagal menahan tiket',
      message: err instanceof Error ? err.message : 'Terjadi kesalahan. Coba lagi.',
      tone: 'danger',
    });
  }

  // Lanjut menahan kursi (5 menit) & mengunci kuota di keranjang; order baru dibuat saat Bayar di layar pembayaran.
  async function hold(items: CartItem[]) {
    const selection: Selection = {
      quantities: Object.fromEntries(Object.entries(qty).filter(([ticketId, value]) => !seatedTypes.has(ticketId) && value > 0)),
      seatMapId: seatMapData ? String(seatMapData.id) : undefined,
      seats: chosenSeats.map((seat) => ({ id: String(seat.id), label: String(seat.label), ticketTypeId: String(seat.ticket_type_id) })),
    };
    setHolding(true);
    ownHold.current = new Set(selection.seats.map((seat) => seat.id));
    try {
      // Isi keranjang hanya untuk percobaan pertama; bila withAuth mengulang setelah refresh token, keranjang diambil ulang.
      let cached: CartItem[] | undefined = items;
      const holdExpiresAt = await withAuth((token) => {
        const known = cached;
        cached = undefined;
        return OrderService.prepareCart(
          token,
          { quantities: selection.quantities, seatMapId: selection.seatMapId, seatIds: selection.seats.map((seat) => seat.id) },
          known,
        );
      });
      router.push({
        pathname: '/payment/[id]',
        params: { id, selection: JSON.stringify(selection), holdExpiresAt: holdExpiresAt ?? undefined },
      });
    } catch (err) {
      ownHold.current = new Set();
      showError(err);
      // Denah dimuat ulang agar kursi yang gagal ditahan terlihat statusnya.
      if (selection.seats.length) {
        setLiveStatus({});
        reloadSeats();
      }
    } finally {
      setHolding(false);
    }
  }

  // Keranjang dipakai bersama dengan web; minta izin sebelum menghapus tiket acara lain.
  async function proceed() {
    setHolding(true);
    let items: CartItem[];
    try {
      items = (await withAuth(OrderService.getCart)).items;
    } catch (err) {
      setHolding(false);
      showError(err);
      return;
    }
    const ours = new Set(tickets.map((ticket) => String(ticket.id)));
    const others = items.filter((item) => !ours.has(String(item.ticket_type_id)));
    if (!others.length) return hold(items);
    setHolding(false);
    dialog.show({
      title: 'Keranjang berisi acara lain',
      message: `Ada ${others.length} jenis tiket acara lain di keranjang kamu. Checkout membayar seluruh isi keranjang, jadi tiket itu akan dihapus dulu.`,
      icon: 'shopping_cart',
      actions: [
        { label: 'Batal', style: 'cancel' },
        // Tidak di-await: dialog langsung tertutup, loading tampil di tombol Lanjut.
        { label: 'Hapus & lanjut', style: 'destructive', onPress: () => void hold(items) },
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
              <Text className="text-lg font-extrabold text-fg">{formatRupiah(subtotal)}</Text>
            </View>
            {!isBuyer ? (
              <Text className="max-w-[160px] text-right text-sm text-muted">Pembelian hanya untuk akun pembeli</Text>
            ) : (
            <PressableScale
              onPress={proceed}
              disabled={holding || count === 0 || !seatsReady}
              accessibilityRole="button"
              accessibilityState={{ busy: holding, disabled: count === 0 || !seatsReady }}
              style={{ opacity: count === 0 || !seatsReady ? 0.5 : 1 }}
              className="h-12 min-w-[132px] flex-row items-center justify-center gap-2 rounded-full bg-accent px-5">
              {holding ? (
                <ActivityIndicator color={T.onAccent} />
              ) : (
                <>
                  <Text className="font-extrabold text-on-accent">Lanjut</Text>
                  <Icon name="arrow_forward" size={20} color={T.onAccent} />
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
