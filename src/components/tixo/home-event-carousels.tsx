import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { T } from '@/constants/tixo';
import { formatEventDate, getEventCategory } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';
import type { PromoBanner } from '@/types/banner.types';

import { EventArt } from './event-art';
import { PressableScale } from './pressable-scale';

const POSTER_GAP = 12;
const POSTER_INSET = 20;

function openEvent(id: BackendEvent['id']) {
  router.push({ pathname: '/event/[id]', params: { id: String(id) } });
}

const AUTOPLAY_MS = 5000;

export function EventBannerCarousel({ events, width }: { events: BackendEvent[]; width: number }) {
  const [active, setActive] = useState(0);
  const [dragging, setDragging] = useState(false);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  // Titik menyempit agar banyak banner tetap muat satu baris.
  const dotWidth = Math.min(48, Math.floor(width / Math.max(events.length, 1)));

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.set(e.contentOffset.x);
  });

  function goTo(index: number) {
    scroller.current?.scrollTo({ x: index * width, animated: !reduceMotion });
    setActive(index);
  }

  // Geser otomatis; berhenti selama banner sedang disentuh/digeser.
  useEffect(() => {
    if (reduceMotion || dragging || events.length < 2) return;
    const timer = setTimeout(() => goTo((active + 1) % events.length), AUTOPLAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, dragging, events.length, reduceMotion]);

  return (
    <View className="mx-5 overflow-hidden rounded-[24px] border border-line bg-card">
      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setDragging(true)}
        onMomentumScrollEnd={(e) => {
          setDragging(false);
          const index = Math.round(e.nativeEvent.contentOffset.x / width);
          setActive(Math.max(0, Math.min(index, events.length - 1)));
        }}
        showsHorizontalScrollIndicator={false}>
        {events.map((event, index) => (
          <BannerSlide key={event.id} event={event} index={index} width={width} scrollX={scrollX} />
        ))}
      </Animated.ScrollView>
      {events.length > 1 && (
        <View className="flex-row justify-center border-t border-line">
          {events.map((event, index) => (
            <PressableScale
              key={event.id}
              onPress={() => goTo(index)}
              accessibilityRole="button"
              accessibilityLabel={`Banner ${index + 1} dari ${events.length}, ${event.title}`}
              accessibilityState={{ selected: active === index }}
              style={{ width: dotWidth }}
              className="h-12 items-center justify-center">
              <BannerDot index={index} width={width} scrollX={scrollX} />
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

export function PromoBannerCarousel({ banners, width }: { banners: PromoBanner[]; width: number }) {
  const [active, setActive] = useState(0);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const dotWidth = Math.min(48, Math.floor(width / Math.max(banners.length, 1)));

  function goTo(index: number) {
    scroller.current?.scrollTo({ x: index * width, animated: true });
    setActive(index);
  }

  return (
    <View className="mx-5 overflow-hidden rounded-[24px] border border-line bg-card">
      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        onMomentumScrollEnd={(event) => {
          const index = Math.round(event.nativeEvent.contentOffset.x / width);
          setActive(Math.max(0, Math.min(index, banners.length - 1)));
        }}
        showsHorizontalScrollIndicator={false}>
        {banners.map((banner) => (
          <PressableScale
            key={banner.public_id}
            onPress={() => banner.url && void Linking.openURL(banner.url).catch(() => {})}
            disabled={!banner.url}
            accessibilityRole="button"
            accessibilityState={{ disabled: !banner.url }}
            accessibilityLabel={banner.title ? `Banner promosi: ${banner.title}` : 'Banner promosi'}
            style={{ width, aspectRatio: 2.5 }}
            className="justify-end overflow-hidden bg-card px-5 pb-5 pt-4">
            <View className="absolute inset-0">
              <EventArt uri={banner.image} />
            </View>
            {banner.title && (
              <>
                <LinearGradient
                  colors={[T.bg, 'transparent']}
                  start={{ x: 0, y: 0.8 }}
                  end={{ x: 1, y: 0.35 }}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <Text className="w-3/4 text-[22px] font-extrabold leading-7 text-fg" numberOfLines={2}>
                  {banner.title}
                </Text>
              </>
            )}
          </PressableScale>
        ))}
      </Animated.ScrollView>
      {banners.length > 1 && (
        <View className="flex-row justify-center border-t border-line">
          {banners.map((banner, index) => (
            <PressableScale
              key={banner.public_id}
              onPress={() => goTo(index)}
              accessibilityRole="button"
              accessibilityLabel={`Banner ${index + 1} dari ${banners.length}${banner.title ? `, ${banner.title}` : ''}`}
              accessibilityState={{ selected: active === index }}
              style={{ width: dotWidth }}
              className="h-12 items-center justify-center">
              <View className={`h-1.5 rounded-full ${active === index ? 'w-5 bg-accent' : 'w-1.5 bg-muted'}`} />
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

type SlideProps = { index: number; width: number; scrollX: SharedValue<number> };

function BannerSlide({ event, index, width, scrollX }: SlideProps & { event: BackendEvent }) {
  const range = [(index - 1) * width, index * width, (index + 1) * width];

  // Parallax: gambar bergerak lebih lambat dari kartunya.
  const artStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(scrollX.get(), range, [-width * 0.25, 0, width * 0.25], Extrapolation.CLAMP) }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: interpolate(scrollX.get(), range, [width * 0.2, 0, -width * 0.2], Extrapolation.CLAMP) }],
  }));

  return (
    <PressableScale
      scaleTo={0.99}
      accessibilityRole="button"
      accessibilityLabel={`Lihat acara ${event.title}`}
      onPress={() => openEvent(event.id)}
      style={{ width, aspectRatio: 2.5 }}
      className="justify-end overflow-hidden bg-card px-5 pb-5 pt-4">
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: -width * 0.25, right: -width * 0.25 }, artStyle]}>
        <EventArt uri={event.banner || event.thumbnail} />
      </Animated.View>
      <LinearGradient
        colors={[T.bg, 'transparent']}
        start={{ x: 0, y: 0.8 }}
        end={{ x: 1, y: 0.35 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Animated.View style={textStyle} className="w-3/4">
        <Text className="text-xs font-bold text-glow" numberOfLines={1}>
          {event.is_featured ? 'Acara unggulan' : getEventCategory(event.category).name}
        </Text>
        <Text className="mt-1 text-[22px] font-extrabold leading-7 text-fg" numberOfLines={2}>
          {event.title}
        </Text>
        <Text className="mt-1 text-xs font-semibold text-fg" numberOfLines={1}>
          {formatEventDate(event.start_at)}
        </Text>
      </Animated.View>
    </PressableScale>
  );
}

// Titik indikator memanjang & berubah warna mengikuti posisi geser, bukan lompat.
function BannerDot({ index, width, scrollX }: SlideProps) {
  const style = useAnimatedStyle(() => {
    const t = interpolate(scrollX.get(), [(index - 1) * width, index * width, (index + 1) * width], [0, 1, 0], Extrapolation.CLAMP);
    return { width: 6 + t * 14, backgroundColor: interpolateColor(t, [0, 1], [T.muted, T.accent]) };
  });
  return <Animated.View style={[{ height: 6, borderRadius: 3 }, style]} />;
}

export function EventPosterCarousel({ events, width }: { events: BackendEvent[]; width: number }) {
  const cardWidth = Math.min(296, Math.round(width * 0.55));
  const step = cardWidth + POSTER_GAP;

  return (
    <ScrollView
      horizontal
      decelerationRate="normal"
      disableIntervalMomentum
      snapToInterval={step}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingLeft: POSTER_INSET,
        // Ruang ini membuat kartu terakhir bisa berhenti di posisi kiri yang sama.
        paddingRight: width - cardWidth - POSTER_INSET,
        gap: POSTER_GAP,
      }}>
      {events.map((event) => (
        <PressableScale
          key={event.id}
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={`${event.title}, ${formatEventDate(event.start_at)}. Lihat acara.`}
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
        </PressableScale>
      ))}
    </ScrollView>
  );
}
