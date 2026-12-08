import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { T } from '@/constants/tixo';
import { formatEventDate, getEventCategory, getStartingPrice } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';

import { EventArt } from './event-art';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

const POSTER_GAP = 12;

function openEvent(id: BackendEvent['id']) {
  router.push({ pathname: '/event/[id]', params: { id: String(id) } });
}

export function EventBannerCarousel({ events, width }: { events: BackendEvent[]; width: number }) {
  const [active, setActive] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const reduceMotion = useReducedMotion();

  function updateActive({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.round(nativeEvent.contentOffset.x / width);
    setActive(Math.max(0, Math.min(index, events.length - 1)));
  }

  return (
    <View className="mx-5 overflow-hidden rounded-[24px] border border-line bg-card">
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        onScroll={updateActive}
        scrollEventThrottle={32}
        showsHorizontalScrollIndicator={false}>
        {events.map((event) => (
          <PressableScale
            key={event.id}
            scaleTo={0.99}
            accessibilityRole="button"
            accessibilityLabel={`Lihat acara ${event.title}`}
            onPress={() => openEvent(event.id)}
            style={{ width, aspectRatio: 2.5 }}
            className="justify-end overflow-hidden bg-card px-5 pb-5 pt-4">
            <EventArt uri={event.banner || event.thumbnail} />
            <LinearGradient
              colors={[T.bg, 'transparent']}
              start={{ x: 0, y: 0.8 }}
              end={{ x: 1, y: 0.35 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View className="w-3/4">
              <Text className="text-xs font-bold text-glow" numberOfLines={1}>
                {event.is_featured ? 'Acara unggulan' : getEventCategory(event.category).name}
              </Text>
              <Text className="mt-1 text-[22px] font-extrabold leading-7 text-fg" numberOfLines={2}>
                {event.title}
              </Text>
              <Text className="mt-1 text-xs font-semibold text-fg" numberOfLines={1}>
                {formatEventDate(event.start_at)}
              </Text>
            </View>
          </PressableScale>
        ))}
      </ScrollView>
      {events.length > 1 && (
        <View className="flex-row justify-center border-t border-line">
          {events.map((event, index) => (
            <PressableScale
              key={event.id}
              onPress={() => scroller.current?.scrollTo({ x: index * width, animated: !reduceMotion })}
              accessibilityRole="button"
              accessibilityLabel={`Banner ${index + 1} dari ${events.length}, ${event.title}`}
              accessibilityState={{ selected: active === index }}
              className="h-12 w-12 items-center justify-center">
              <View className={`h-1.5 rounded-full ${active === index ? 'w-5 bg-accent' : 'w-1.5 bg-muted'}`} />
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

export function EventPosterCarousel({ events, width }: { events: BackendEvent[]; width: number }) {
  const [active, setActive] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const reduceMotion = useReducedMotion();
  const cardWidth = Math.min(296, Math.round(width * 0.55));
  const step = cardWidth + POSTER_GAP;

  function updateActive({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.round(nativeEvent.contentOffset.x / step);
    setActive(Math.max(0, Math.min(index, events.length - 1)));
  }

  return (
    <>
      <ScrollView
        ref={scroller}
        horizontal
        decelerationRate="fast"
        snapToInterval={step}
        onScroll={updateActive}
        scrollEventThrottle={32}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: (width - cardWidth) / 2, gap: POSTER_GAP }}>
        {events.map((event) => (
          <PressableScale
            key={event.id}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`${event.title}, ${formatEventDate(event.start_at)}, ${getStartingPrice(event)}. Lihat acara.`}
            onPress={() => openEvent(event.id)}
            style={{ width: cardWidth }}
            className="overflow-hidden rounded-[24px] border border-line bg-card">
            <View style={{ aspectRatio: 3 / 4 }} className="justify-end overflow-hidden bg-card">
              <EventArt uri={event.thumbnail || event.banner} />
              <LinearGradient
                colors={['transparent', T.bg]}
                locations={[0.28, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <View className="gap-1 px-4 pb-4 pt-8">
                <Text numberOfLines={1} className="text-xs font-bold text-glow">{getEventCategory(event.category).name}</Text>
                <Text numberOfLines={2} className="text-lg font-extrabold leading-6 text-fg">{event.title}</Text>
                <Text numberOfLines={1} className="text-xs font-medium text-fg">{formatEventDate(event.start_at)}</Text>
                <Text numberOfLines={1} className="text-xs font-medium text-muted">{event.venue?.city?.name ?? event.venue?.name}</Text>
              </View>
            </View>
            <View className="min-h-14 flex-row items-center justify-between gap-2 bg-accent px-4">
              <View className="flex-1 py-2">
                <Text className="text-sm font-extrabold text-on-accent">Lihat acara</Text>
                <Text className="text-xs font-semibold text-on-accent">{getStartingPrice(event)}</Text>
              </View>
              <Icon name="arrow_forward" size={18} color={T.onAccent} />
            </View>
          </PressableScale>
        ))}
      </ScrollView>
      {events.length > 1 && (
        <View className="mt-2 flex-row items-center justify-center gap-3">
          {[-1, 1].map((direction) => {
            const disabled = active + direction < 0 || active + direction >= events.length;
            return (
              <PressableScale
                key={direction}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={direction < 0 ? 'Acara sebelumnya' : 'Acara berikutnya'}
                onPress={() => scroller.current?.scrollTo({ x: (active + direction) * step, animated: !reduceMotion })}
                className={`h-12 w-12 items-center justify-center rounded-full ${disabled ? 'opacity-40' : 'bg-card'}`}>
                <Icon name={direction < 0 ? 'chevron_left' : 'chevron_right'} size={22} />
              </PressableScale>
            );
          })}
        </View>
      )}
    </>
  );
}
