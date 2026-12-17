import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { T } from '@/constants/tixo';
import { formatEventDate, getEventCategory } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';

import { EventArt } from './event-art';
import { PressableScale } from './pressable-scale';

export function EventImageCard({ event, width }: { event: BackendEvent; width: number }) {
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: String(event.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${formatEventDate(event.start_at)}. Lihat acara.`}
      style={{ width, aspectRatio: 3 / 4 }}
      className="overflow-hidden rounded-[24px] border border-line bg-card">
      <View style={StyleSheet.absoluteFill}>
        <EventArt uri={event.thumbnail || event.banner} />
      </View>
      <LinearGradient
        colors={['transparent', T.bg]}
        locations={[0.28, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View className="flex-1 justify-end gap-1 px-5 pb-5 pt-8">
        <Text numberOfLines={1} className="text-sm font-bold text-glow">{getEventCategory(event.category).name}</Text>
        <Text numberOfLines={2} className="text-2xl font-extrabold leading-8 text-fg">{event.title}</Text>
        <Text numberOfLines={1} className="mt-1 text-sm font-medium text-fg">{formatEventDate(event.start_at)}</Text>
        <Text numberOfLines={1} className="text-sm font-medium text-muted">{event.venue?.city?.name ?? event.venue?.name}</Text>
      </View>
    </PressableScale>
  );
}
