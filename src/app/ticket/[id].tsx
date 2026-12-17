import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventFeedState } from '@/components/tixo/event-feed-state';
import { EventArt } from '@/components/tixo/event-art';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { rise, T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import { formatEventDate, formatEventTime } from '@/lib/event';
import { EventService } from '@/services/event.service';
import { OrderService } from '@/services/order.service';
import type { MyTicket } from '@/types/order.types';

function DetailCell({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 gap-1">
      <Text className="text-xs font-medium text-muted">{label}</Text>
      <Text numberOfLines={2} className="text-[15px] font-bold text-fg">{value}</Text>
    </View>
  );
}

export default function TicketDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { withAuth } = useAuth();
  const insets = useSafeAreaInsets();
  const [ticket, setTicket] = useState<MyTicket>();
  const [category, setCategory] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [venue, setVenue] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    (async () => {
      await Promise.resolve();
      if (!current) return;
      setTicket(undefined);
      setError(undefined);
      setLoading(true);
      if (!id) {
        setError('Tiket tidak ditemukan.');
        setLoading(false);
        return;
      }
      try {
        const data = await withAuth((token) => OrderService.getMyTicket(token, id));
        if (!current) return;
        setTicket(data);
        setCategory(data.ticket_type.name);
        setVenue(data.event.venue.name);
        try {
          const event = await EventService.getById(data.event.id);
          if (!current) return;
          setCategory(event.category?.name || data.ticket_type.name);
          setSubtitle(event.summary || '');
          setVenue([event.venue?.name, event.venue?.city?.name].filter(Boolean).join(', ') || data.event.venue.name);
        } catch {
          // Detail tiket tetap tampil jika info kategori acara gagal dimuat.
        }
      } catch (cause) {
        if (!current) return;
        setError(cause instanceof ApiError ? cause.message : 'Gagal memuat tiket. Coba lagi.');
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => { current = false; };
  }, [attempt, id, withAuth]);

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      <View
        style={{ paddingTop: insets.top + 8, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}
        className="flex-row items-center justify-between pb-3">
        <PressableScale onPress={() => router.back()} accessibilityLabel="Kembali ke Tiketku" accessibilityRole="button"
          className="h-11 w-11 items-center justify-center rounded-full bg-card">
          <Icon name="arrow_back" size={20} />
        </PressableScale>
        <Text className="text-base font-extrabold text-fg">E-Tiket</Text>
        <View className="h-11 w-11" />
      </View>

      <View className="flex-1 px-5 pb-3 pt-2">
        {loading && <EventFeedState isLoading message="Memuat detail tiket…" />}
        {!!error && !ticket && <EventFeedState message={error} onRetry={() => setAttempt((value) => value + 1)} />}
        {ticket && <Animated.View entering={rise()} className="mx-auto w-full max-w-[440px] flex-1">
          <View className="flex-1 overflow-hidden rounded-[28px] border border-line bg-card">
            <View style={{ height: 3, backgroundColor: T.accent }} />
            <View className="relative w-full overflow-hidden" style={{ aspectRatio: 2.2 }}>
              <EventArt uri={ticket.event.banner || ticket.event.thumbnail} />
            </View>

            <View className="flex-1 px-4 pb-3 pt-3">
              <Text numberOfLines={2} className="text-center text-[21px] font-extrabold text-fg">
                {ticket.event.title}
              </Text>
              {!!subtitle && <Text numberOfLines={1} className="mt-0.5 text-center text-sm text-muted">{subtitle}</Text>}

              <View className="my-3 border-t border-dashed border-line" />
              <View className="flex-row gap-4">
                <DetailCell label="Tanggal" value={formatEventDate(ticket.event.start_at)} />
                <DetailCell label="Waktu" value={formatEventTime(ticket.event.start_at)} />
              </View>
              <View className="mt-3 flex-row gap-4">
                <DetailCell label="Venue" value={venue} />
                <DetailCell label="Kategori" value={category} />
              </View>
              <View className="mt-3 flex-row gap-4">
                <DetailCell label="Jenis Tiket" value={ticket.ticket_type.name} />
              </View>

              <View className="relative my-3 flex-row items-center">
                <View className="flex-1 border-t border-dashed border-line" />
                <View pointerEvents="none" style={{ position: 'absolute', left: -25, top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: T.bg }} />
                <View pointerEvents="none" style={{ position: 'absolute', right: -25, top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: T.bg }} />
              </View>

              <View className="min-h-[110px] flex-1 items-center justify-center">
                <View className="rounded-xl p-2" style={{ backgroundColor: '#FFFFFF' }}>
                  <Image source={{ uri: ticket.qr_code }} accessibilityLabel={`QR tiket ${ticket.ticket_code}`}
                    resizeMode="contain" style={{ width: '54%', maxWidth: 210, aspectRatio: 1 }} />
                </View>
              </View>
              <Text selectable className="mt-1 text-center text-xs font-bold tracking-[1.5px] text-fg">
                {ticket.ticket_code}
              </Text>
              <Text className="mt-1 text-center text-xs text-muted">Tunjukkan QR ini ke petugas saat masuk.</Text>
              <Text className="mt-2 text-center text-[11px] text-glow">
                {ticket.ticket_type.name} · Pesanan {ticket.order.order_number}
              </Text>
            </View>
          </View>
        </Animated.View>}
      </View>
    </View>
  );
}
