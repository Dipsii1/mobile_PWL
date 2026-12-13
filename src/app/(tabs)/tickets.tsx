import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { PurchaseRow } from '@/components/tixo/purchase-row';
import { TabFade } from '@/components/tixo/tab-fade';
import { rise, SPRING_SOFT, T, TAB_INSET } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { ApiError } from '@/lib/api';
import { canResumePayment, groupActiveTickets } from '@/lib/order';
import { OrderService } from '@/services/order.service';
import type { MyOrder, MyTicket, OrderStatus } from '@/types/order.types';

type Tab = 'active' | 'orders';
const TABS: { key: Tab; label: string }[] = [
  { key: 'active', label: 'Tiket aktif' },
  { key: 'orders', label: 'Daftar transaksi' },
];

// Warna sukses/bahaya sama dengan TONES di dialog.tsx.
const SUCCESS = '#0EA472';
const ORDER_STATUS: Record<OrderStatus, { label: string; color: string }> = {
  pending: { label: 'Menunggu pembayaran', color: T.glow },
  paid: { label: 'Berhasil', color: SUCCESS },
  expired: { label: 'Kedaluwarsa', color: T.muted },
  cancelled: { label: 'Dibatalkan', color: '#DC2626' },
  refunded: { label: 'Dikembalikan', color: T.muted },
};

function TabSwitcher({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const width = useSharedValue(0);
  const index = TABS.findIndex((item) => item.key === tab);
  const indicator = useAnimatedStyle(() => ({
    width: width.get() / TABS.length,
    transform: [{ translateX: withSpring((width.get() / TABS.length) * index, SPRING_SOFT) }],
  }));

  return (
    <View accessibilityRole="tablist" onLayout={(e) => width.set(e.nativeEvent.layout.width)} className="flex-row border-b border-line">
      {TABS.map((item) => {
        const active = item.key === tab;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className="min-h-14 flex-1 items-center justify-center">
            <Text className={`text-sm font-extrabold uppercase tracking-wide ${active ? 'text-fg' : 'text-muted'}`}>{item.label}</Text>
          </Pressable>
        );
      })}
      <Animated.View style={indicator} className="absolute -bottom-px left-0 h-0.5 rounded-full bg-accent" />
    </View>
  );
}

export default function TicketsScreen() {
  const insets = useSafeAreaInsets();
  const { withAuth } = useAuth();
  const [tab, setTab] = useState<Tab>('active');
  const [tickets, setTickets] = useState<MyTicket[] | null>(null);
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // shortcut: hanya 50 tiket & 20 transaksi terbaru, tambah paginasi bila riwayat pembeli makin panjang.
  const load = useCallback(async () => {
    try {
      const [ticketList, orderList] = await Promise.all([withAuth(OrderService.getMyTickets), withAuth(OrderService.getMyOrders)]);
      setTickets(ticketList.data);
      setOrders(orderList.data);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Gagal memuat tiket. Coba lagi.');
    } finally {
      setNow(Date.now());
    }
  }, [withAuth]);

  // Muat ulang tiap tab dibuka (mis. setelah selesai bayar).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Order lunas/kedaluwarsa dari server: tiket & status transaksi ikut diperbarui.
  useSocketEvent<{ order_number: string }>('order:updated', () => {
    load();
  });

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function resume(order: MyOrder) {
    if (!order.payment?.method) return;
    router.push({
      pathname: '/payment/[id]',
      params: { id: order.items[0]?.event.id ?? '', orderId: order.id, method: order.payment.method },
    });
  }

  const groups = groupActiveTickets(tickets ?? [], now);
  const loading = !error && (tickets === null || orders === null);

  return (
    <TabFade>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 12, paddingLeft: insets.left, paddingRight: insets.right }} className="bg-page">
        <View className="w-full max-w-[640px] self-center">
          <Text accessibilityRole="header" className="px-6 text-[28px] font-extrabold tracking-tight text-fg">Tiketku</Text>
          <View className="mt-3">
            <TabSwitcher tab={tab} onChange={setTab} />
          </View>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.accent} colors={[T.accent]} />}
        contentContainerStyle={{
          paddingTop: 8,
          paddingBottom: insets.bottom + TAB_INSET + 24,
          paddingLeft: insets.left + 24,
          paddingRight: insets.right + 24,
        }}>
        <View className="w-full max-w-[592px] self-center">
          {error && (
            <View className="mt-4">
              <EventFeedState message={error} onRetry={load} />
            </View>
          )}
          {loading && (
            <View className="mt-4">
              <EventFeedState isLoading message="Memuat tiket…" />
            </View>
          )}

          {!loading && tab === 'active' && (
            <Animated.View key="active" entering={rise()}>
              {groups.map((group) => {
                const open = openGroup === group.key;
                return (
                  <PurchaseRow
                    key={group.key}
                    event={group.event}
                    count={group.tickets.length}
                    status={{ label: open ? 'Tutup QR' : 'Lihat QR', color: SUCCESS }}
                    expanded={open}
                    accessibilityLabel={`${group.event.title}, ${group.tickets.length} tiket. ${open ? 'Sembunyikan' : 'Tampilkan'} QR`}
                    onPress={() => setOpenGroup(open ? null : group.key)}>
                    {open && (
                      <Animated.View entering={FadeIn.duration(220)} className="mt-4 gap-3">
                        {group.tickets.map((ticket) => (
                          <View key={ticket.id} className="items-center gap-2 rounded-2xl border border-line bg-card p-4">
                            <Text className="text-sm font-bold text-glow">{ticket.ticket_type.name}</Text>
                            {/* Latar putih wajib: QR di atas latar gelap sering gagal dibaca scanner. */}
                            <View className="rounded-2xl p-3" style={{ backgroundColor: '#FFFFFF' }}>
                              <Image source={{ uri: ticket.qr_code }} accessibilityLabel={`QR tiket ${ticket.ticket_code}`} style={{ width: 200, height: 200 }} />
                            </View>
                            <Text selectable className="text-sm font-bold tracking-wide text-fg">{ticket.ticket_code}</Text>
                            <Text className="text-center text-xs text-muted">Tunjukkan QR ini ke petugas di pintu masuk.</Text>
                          </View>
                        ))}
                      </Animated.View>
                    )}
                  </PurchaseRow>
                );
              })}
              {groups.length === 0 && tickets && (
                <View className="mt-4 items-center rounded-3xl border border-line bg-card px-5 py-8">
                  <View className="h-16 w-16 items-center justify-center rounded-3xl bg-accent-soft">
                    <Icon name="qr_code_2" size={32} color={T.accent} />
                  </View>
                  <Text className="mt-4 text-base font-extrabold text-fg">Belum ada tiket aktif</Text>
                  <Text className="mt-1 text-center text-sm leading-5 text-muted">Tiket konser yang sudah lunas akan muncul di sini.</Text>
                  <PressableScale
                    onPress={() => router.navigate('/explore')}
                    accessibilityRole="button"
                    className="mt-5 h-12 flex-row items-center gap-2 rounded-2xl bg-accent px-5">
                    <Text className="text-[15px] font-bold text-on-accent">Jelajahi konser</Text>
                    <Icon name="arrow_forward" size={18} color={T.onAccent} />
                  </PressableScale>
                </View>
              )}
            </Animated.View>
          )}

          {!loading && tab === 'orders' && (
            <Animated.View key="orders" entering={rise()}>
              {orders?.map((order) => {
                const event = order.items[0]?.event;
                if (!event) return null;
                const status = ORDER_STATUS[order.status] ?? ORDER_STATUS.expired;
                const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
                return (
                  <PurchaseRow
                    key={order.id}
                    event={event}
                    count={count}
                    status={status}
                    accessibilityLabel={`${event.title}, ${count} tiket, ${status.label}`}>
                    {canResumePayment(order, now) && (
                      <PressableScale
                        onPress={() => resume(order)}
                        accessibilityRole="button"
                        accessibilityLabel={`Lanjut bayar pesanan ${order.order_number}`}
                        className="mt-4 h-11 flex-row items-center justify-center gap-2 rounded-full bg-accent">
                        <Icon name="payments" size={18} color={T.onAccent} />
                        <Text className="font-extrabold text-on-accent">Lanjut bayar</Text>
                      </PressableScale>
                    )}
                  </PurchaseRow>
                );
              })}
              {orders?.length === 0 && (
                <View className="mt-4">
                  <EventFeedState message="Belum ada transaksi." />
                </View>
              )}
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </TabFade>
  );
}
