import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { T } from '@/constants/tixo';
import { formatEventDate, formatEventTime, getStartingPrice } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';

import { EventArt } from './event-art';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

export function EventRow({ event, showSchedule = false }: { event: BackendEvent; showSchedule?: boolean }) {
  const date = formatEventDate(event.start_at);
  const city = event.venue?.city?.name;
  const venue = [event.venue?.name, city].filter(Boolean).join(' · ');
  const details = showSchedule
    ? `${date} · ${formatEventTime(event.start_at)}`
    : [date, city].filter(Boolean).join(' · ');

  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: String(event.id) } })}
      accessibilityRole="button"
      className="flex-row items-center gap-3 rounded-3xl border border-line bg-card p-3">
      <View className="h-20 w-[60px] overflow-hidden rounded-xl bg-line">
        <EventArt uri={event.thumbnail || event.banner} />
      </View>
      <View className="flex-1 gap-1">
        <Text numberOfLines={2} className="text-[15px] font-bold text-fg">{event.title}</Text>
        <Text numberOfLines={showSchedule ? 2 : 1} className="text-xs text-muted">
          {details}
        </Text>
        {!showSchedule && (
          <Text numberOfLines={1} className="text-xs font-bold text-glow">{getStartingPrice(event)}</Text>
        )}
        {showSchedule && venue !== '' && (
          <Text numberOfLines={2} className="text-xs text-muted">{venue}</Text>
        )}
      </View>
      <Icon name="chevron_right" size={20} color={T.muted} />
    </PressableScale>
  );
}
