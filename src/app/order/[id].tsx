import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { formatEventDate, formatEventTime } from '@/lib/event';
import { canResumePayment, PAYMENT_METHODS } from '@/lib/order';
import { formatRupiah } from '@/services/event.service';
import { OrderService } from '@/services/order.service';
import type { MyOrder, OrderStatus } from '@/types/order.types';

const STATUS: Record<OrderStatus, { label: string; color: string }> = {
  pending: { label: 'Menunggu pembayaran', color: T.glow },
  paid: { label: 'Berhasil', color: '#0EA472' },
  expired: { label: 'Kedaluwarsa', color: T.muted },
  cancelled: { label: 'Dibatalkan', color: '#DC2626' },
  refunded: { label: 'Dikembalikan', color: T.muted },
};
const dateFormat = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta',
});

function Money({ label, value, total }: { label: string; value: number; total?: boolean }) {
  return <View className="flex-row justify-between gap-3">
    <Text className={total ? 'font-extrabold text-fg' : 'text-sm text-muted'}>{label}</Text>
    <Text className={total ? 'font-extrabold text-glow' : 'text-sm font-semibold text-fg'}>{formatRupiah(value)}</Text>
  </View>;
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { withAuth } = useAuth();
  const [order, setOrder] = useState<MyOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    (id ? withAuth((token) => OrderService.getMyOrder(token, id)) : Promise.resolve(null))
      .then((value) => {
        if (!active) return;
        if (value) { setOrder(value); setError(null); } else { setOrder(null); setError('Transaksi tidak ditemukan di riwayat akunmu.'); }
      })
      .catch(() => { if (active) setError('Gagal memuat rincian transaksi. Coba lagi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, retry, withAuth]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!order || !['pending', 'expired'].includes(order.status) || order.payment?.status !== 'pending') return;
    const timer = setInterval(() => setRetry((value) => value + 1), 30_000);
    return () => clearInterval(timer);
  }, [order]);

  const status = order ? STATUS[order.status] : null;
  const method = order?.payment?.method
    ? PAYMENT_METHODS.find((item) => item.value === order.payment?.method)?.label
    : null;
  const eventId = order?.items[0]?.event.id;
  const continuePayment = () => {
    if (order?.payment?.method && eventId) router.push({
      pathname: '/payment/[id]',
      params: { id: eventId, orderId: order.id, method: order.payment.method },
    });
  };

  return <View className="flex-1 bg-page">
    <StatusBar style="light" />
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20 }} className="h-14 flex-row items-center gap-3">
      <PressableScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Kembali"
        className="h-11 w-11 items-center justify-center rounded-full bg-card">
        <Icon name="arrow_back" size={20} />
      </PressableScale>
      <Text accessibilityRole="header" className="text-xl font-extrabold text-fg">Rincian transaksi</Text>
    </View>
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 32, paddingBottom: insets.bottom + 28 }}>
      <View className="mx-auto w-full max-w-[640px] gap-4">
        {loading && <EventFeedState isLoading message="Memuat rincian transaksi…" />}
        {!!error && !order && <EventFeedState message={error} onRetry={() => { setError(null); setLoading(true); setRetry((value) => value + 1); }} />}
        {order && status && <>
          <View className="gap-4 rounded-3xl border border-line bg-card p-5">
            <View className="flex-row items-center justify-between gap-3">
              <Text className="text-base font-extrabold text-fg">Detail invoice</Text>
              <View className="rounded-full bg-accent-soft px-3 py-1.5">
                <Text className="text-xs font-extrabold" style={{ color: status.color }}>{status.label}</Text>
              </View>
            </View>
            <View className="items-center gap-1 py-1">
              <Text className="text-3xl font-extrabold tracking-tight text-fg">{formatRupiah(order.total)}</Text>
              <Text className="text-xs text-muted">
                {order.status === 'pending' && order.expired_at
                  ? `Batas bayar ${dateFormat.format(new Date(order.expired_at))} WIB`
                  : `Transaksi dibuat ${dateFormat.format(new Date(order.created_at))} WIB`}
              </Text>
            </View>
            <View className="h-px bg-line" />
            <View className="flex-row items-center justify-between gap-3">
              <Text className="text-xs text-muted">Nomor invoice</Text>
              <Text selectable className="text-sm font-bold text-fg">{order.order_number}</Text>
            </View>
          </View>
          <View className="gap-3 rounded-3xl border border-line bg-card p-5">
            <Text className="text-base font-extrabold text-fg">Rincian tiket</Text>
            {order.items.map((item, index) => <View key={item.ticket_type.id + '-' + index} className="gap-2">
              {index > 0 && <View className="h-px bg-line" />}
              <Text className="font-bold text-fg">{item.event.title}</Text>
              <Text className="text-xs text-muted">
                {formatEventDate(item.event.start_at)} · {formatEventTime(item.event.start_at)} · {item.event.venue.name}
              </Text>
              <View className="flex-row justify-between gap-3">
                <Text className="flex-1 text-sm text-muted">{item.ticket_type.name} × {item.quantity}</Text>
                <Text className="text-sm font-bold text-fg">{formatRupiah(item.subtotal)}</Text>
              </View>
            </View>)}
          </View>
          <View className="gap-3 rounded-3xl border border-line bg-card p-5">
            <Text className="text-base font-extrabold text-fg">Ringkasan pembayaran</Text>
            <Money label="Subtotal" value={order.subtotal} />
            {order.discount > 0 && <Money label="Diskon" value={-order.discount} />}
            <Money label="Biaya layanan" value={order.service_fee} />
            <View className="h-px bg-line" />
            <Money label="Total" value={order.total} total />
            <Text className="mt-2 text-sm text-muted">Metode: {method ?? (order.payment ? 'Pembayaran' : 'Belum dibayar')}</Text>
            {order.payment?.status && <Text className="text-sm text-muted">
              Status pembayaran: {order.status === 'expired' && order.payment.status === 'pending'
                ? 'Kedaluwarsa (menunggu konfirmasi Midtrans)'
                : order.payment.status}
            </Text>}
          </View>
          {canResumePayment(order, now) && <PressableScale onPress={continuePayment} accessibilityRole="button"
            className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-accent">
            <Icon name="payments" size={19} color={T.onAccent} />
            <Text className="font-extrabold text-on-accent">Lanjut bayar</Text>
          </PressableScale>}
          {order.status === 'paid' && <PressableScale onPress={() => router.navigate('/tickets')} accessibilityRole="button"
            className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-accent">
            <Icon name="qr_code_2" size={19} color={T.onAccent} />
            <Text className="font-extrabold text-on-accent">Buka tiketku</Text>
          </PressableScale>}
        </>}
      </View>
    </ScrollView>
  </View>;
}
