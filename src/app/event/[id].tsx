import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventArt } from '@/components/tixo/event-art';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { ExpandSection } from '@/components/tixo/expand-section';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { SeatMapView } from '@/components/tixo/seat-map-view';
import { rise, T } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { TERMS, TERMS_UPDATED } from '@/data/terms';
import { useEventDetail, useSeatMap } from '@/hooks/use-events';
import { formatEventDate, formatEventTime, formatTicketPrice, getEventCategory } from '@/lib/event';
import { maxQty } from '@/lib/order';
import { formatRupiah } from '@/services/event.service';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { data: event, error, isLoading, reload } = useEventDetail(id);
  const { data: seatMap } = useSeatMap(id);
  const { user } = useAuth();
  const [now] = useState(() => Date.now());
  const hasSeatMap = !!seatMap && (seatMap.sections.length + seatMap.seats.length + (seatMap.shapes?.length ?? 0)) > 0;

  const tickets = event?.ticketTypes ?? [];
  const showBuyBar = tickets.length > 0;
  // Explore juga menampilkan acara lama; yang sudah selesai dianggap habis.
  const ended = !!event && Date.parse(event.end_at) < now;
  const available = tickets.filter((ticket) => maxQty(ticket) > 0);
  const lowestPrice = !ended && available.length ? Math.min(...available.map((ticket) => Number(ticket.price))) : null;

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingTop: event ? 0 : insets.top + 72, paddingBottom: insets.bottom + (showBuyBar ? 120 : 32) }}>
        {event && (
          <Animated.View entering={rise()} className="w-full border-b border-line" style={{ aspectRatio: 16 / 9 }}>
            <EventArt uri={event.banner || event.poster || event.thumbnail} />
          </Animated.View>
        )}
        <View
          className="w-full max-w-[640px] self-center"
          style={{ paddingLeft: insets.left + 20, paddingRight: insets.right + 20, paddingTop: event ? 20 : 0 }}>
          {isLoading && <EventFeedState isLoading message="Memuat detail acara…" />}
          {error && <EventFeedState message={error} onRetry={reload} />}

          {event && (
            <>
              <Animated.View entering={rise(40)}>
                <View className="gap-4">
                  <View className="gap-1">
                    <Text className="text-sm font-bold text-glow">{getEventCategory(event.category).name}</Text>
                    <Text accessibilityRole="header" className="text-3xl font-extrabold text-fg">{event.title}</Text>
                  </View>
                  <View className="gap-3 rounded-2xl border border-line bg-card p-4">
                    <View className="flex-row items-start gap-3">
                      <Icon name="calendar_today" size={20} color={T.accent} />
                      <Text className="flex-1 text-sm text-fg">
                        {formatEventDate(event.start_at)} · {formatEventTime(event.start_at)}
                      </Text>
                    </View>
                    <View className="flex-row items-start gap-3">
                      <Icon name="location_on" size={20} color={T.accent} />
                      <View className="flex-1 gap-1">
                        <Text className="text-sm font-semibold text-fg">{[event.venue?.name, event.venue?.city?.name].filter(Boolean).join(', ') || 'Lokasi menyusul'}</Text>
                        {!!event.venue?.address && <Text className="text-sm text-muted">{event.venue?.address}</Text>}
                      </View>
                    </View>
                  </View>
                </View>
              </Animated.View>

              <Animated.View entering={rise(70)}>
                <View className="mt-6 gap-3">
                  {!!(event.description || event.summary) && (
                    <ExpandSection title="Tentang acara">
                      <Text className="text-sm leading-6 text-muted">{event.description || event.summary}</Text>
                    </ExpandSection>
                  )}
                  <ExpandSection title="Jenis tiket">
                    {event.ticketTypes?.map((ticket) => (
                      <View key={ticket.id} className="flex-row items-center gap-3 rounded-2xl border border-line bg-page p-4">
                        <View className="flex-1 gap-1">
                          <Text className="font-bold text-fg">{ticket.name}</Text>
                          {!!ticket.description && <Text className="text-sm text-muted">{ticket.description}</Text>}
                          <Text className="text-sm font-bold text-glow">{formatTicketPrice(ticket)}</Text>
                        </View>
                        {maxQty(ticket) === 0 && <Text className="text-sm font-bold text-muted">Habis</Text>}
                      </View>
                    ))}
                    {!event.ticketTypes?.length && <Text className="text-sm text-muted">Info tiket segera hadir.</Text>}
                  </ExpandSection>
                </View>
              </Animated.View>

              {hasSeatMap && (
                <Animated.View entering={rise(140)} className="mt-3">
                  <ExpandSection title="Denah venue">
                    <SeatMapView map={seatMap} />
                  </ExpandSection>
                </Animated.View>
              )}

              <Animated.View entering={rise(210)} className="mt-3">
                <ExpandSection title="Syarat & ketentuan">
                  <Text className="text-xs text-muted">Terakhir diperbarui {TERMS_UPDATED}</Text>
                  {TERMS.map((term, index) => (
                    <View key={term.title} className="gap-1">
                      <Text className="font-bold text-fg">{index + 1}. {term.title}</Text>
                      <Text className="text-sm leading-6 text-muted">{term.content}</Text>
                    </View>
                  ))}
                </ExpandSection>
              </Animated.View>
            </>
          )}
        </View>
      </ScrollView>
      {showBuyBar && (
        <View
          className="absolute bottom-0 left-0 right-0 border-t border-line bg-page"
          style={{ paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }}>
          <View className="w-full max-w-[640px] flex-row items-center gap-4 self-center pt-3">
            <View className="flex-1">
              <Text className="text-lg font-extrabold text-fg">
                {ended ? 'Acara selesai' : lowestPrice === null ? 'Habis terjual' : lowestPrice === 0 ? 'Gratis' : formatRupiah(lowestPrice)}
              </Text>
            </View>
            {user?.role !== 'buyer' ? (
              <Text className="max-w-[160px] text-right text-sm text-muted">Pembelian hanya untuk akun pembeli</Text>
            ) : (
            <PressableScale
              onPress={() => router.push({ pathname: '/checkout/[id]', params: { id } })}
              disabled={lowestPrice === null}
              accessibilityRole="button"
              accessibilityState={{ disabled: lowestPrice === null }}
              style={{ opacity: lowestPrice === null ? 0.5 : 1 }}
              className="h-12 min-w-[132px] flex-row items-center justify-center gap-2 rounded-full bg-accent px-5">
              <Icon name="confirmation_number" size={20} color={T.onAccent} />
              <Text className="font-extrabold text-on-accent">Beli tiket</Text>
            </PressableScale>
            )}
          </View>
        </View>
      )}
      <PressableScale
        onPress={() => router.canGoBack() ? router.back() : router.replace('/home')}
        accessibilityRole="button"
        accessibilityLabel="Kembali"
        style={{ position: 'absolute', top: insets.top + 8, left: insets.left + 20 }}
        className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
        <Icon name="arrow_back" size={23} />
      </PressableScale>
    </View>
  );
}
