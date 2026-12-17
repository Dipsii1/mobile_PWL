import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { T } from '@/constants/tixo';
import { formatEventDate, formatEventTime } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';

import { EventArt } from './event-art';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

export function EventRow({ event, showSchedule = false, size = 'regular' }: {
  event: BackendEvent;
  showSchedule?: boolean;
  size?: 'regular' | 'large';
}) {
  const date = formatEventDate(event.start_at);
  const city = event.venue?.city?.name;
  const venue = [event.venue?.name, city].filter(Boolean).join(' · ');
  const large = size === 'large';
  const details = showSchedule
    ? `${date} · ${formatEventTime(event.start_at)}`
    : [date, city].filter(Boolean).join(' · ');

  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: String(event.id) } })}
      accessibilityRole="button"
      className={`flex-row items-center gap-3 rounded-3xl border border-line bg-card ${large ? 'p-4' : 'p-3'}`}>
      <View className={`${large ? 'h-28 w-[84px] rounded-2xl' : 'h-20 w-[60px] rounded-xl'} overflow-hidden bg-line`}>
        <EventArt uri={event.thumbnail || event.banner} />
      </View>
      <View className="flex-1 gap-1">
        <Text numberOfLines={2} className={large ? 'text-base font-bold text-fg' : 'text-[15px] font-bold text-fg'}>{event.title}</Text>
        <Text numberOfLines={showSchedule ? 2 : 1} className={large ? 'text-sm text-muted' : 'text-xs text-muted'}>
          {details}
        </Text>
        {showSchedule && venue !== '' && (
          <Text numberOfLines={2} className={large ? 'text-sm text-muted' : 'text-xs text-muted'}>{venue}</Text>
        )}
      </View>
      <Icon name="chevron_right" size={large ? 22 : 20} color={T.muted} />
    </PressableScale>
  );
}
