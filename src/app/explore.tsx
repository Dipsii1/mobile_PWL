import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/tixo/chip';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { EventRow } from '@/components/tixo/event-row';
import { Field } from '@/components/tixo/field';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { rise, stagger, T } from '@/constants/tixo';
import { useEventList } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { getEventCategory } from '@/lib/event';

const PAGE_SIZE = 12;
// shortcut: kategori diambil dari 50 event pertama (backend belum punya endpoint kategori publik), ganti bila endpoint ada.
const CATEGORY_SAMPLE = 50;

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, reload } = useEventList(page, PAGE_SIZE, search, category);
  const { data: sample, reload: reloadSample } = useEventList(1, CATEGORY_SAMPLE);
  const handlePublished = useCallback(() => {
    reload();
    reloadSample();
  }, [reload, reloadSample]);
  useSocketEvent('event:published', handlePublished);
  const categories = [
    { slug: '', name: 'Semua', icon: 'apps' },
    ...new Map((sample?.data ?? []).map((event) => getEventCategory(event.category)).map((entry) => [entry.slug, entry])).values(),
  ];

  useEffect(() => {
    const query = input.trim();
    if (query === search) return;
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [input, search]);

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-page">
      <StatusBar style="light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={!!data && isLoading}
            onRefresh={reload}
            tintColor={T.accent}
            colors={[T.accent]}
          />
        }
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 32,
          paddingLeft: insets.left + 20,
          paddingRight: insets.right + 20,
        }}>
        <View className="w-full max-w-[720px] self-center">
          <Animated.View entering={rise()}>
            <View className="gap-4">
              <View className="flex-row items-center gap-3">
                <PressableScale
                  onPress={() => router.canGoBack() ? router.back() : router.replace('/home')}
                  accessibilityRole="button"
                  accessibilityLabel="Kembali"
                  className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
                  <Icon name="arrow_back" size={23} />
                </PressableScale>
                <Text accessibilityRole="header" className="text-[28px] font-extrabold tracking-tight text-fg">Jelajah</Text>
              </View>
              <Field
                label="Cari acara"
                icon="search"
                value={input}
                onChangeText={setInput}
                placeholder="Judul atau kata kunci"
                maxLength={255}
                returnKeyType="search"
                accessibilityLabel="Cari acara"
                right={input.length > 0 ? (
                  <PressableScale
                    onPress={() => setInput('')}
                    accessibilityRole="button"
                    accessibilityLabel="Hapus pencarian"
                    className="h-12 w-12 items-center justify-center">
                    <Icon name="close" size={18} color={T.muted} />
                  </PressableScale>
                ) : undefined}
              />
              <View className="flex-row flex-wrap gap-2">
                {categories.map(({ slug, name, icon }) => (
                  <Chip
                    key={slug || 'all'}
                    label={name}
                    icon={icon}
                    selected={category === slug}
                    onPress={() => {
                      setCategory(slug);
                      setPage(1);
                    }}
                  />
                ))}
              </View>
            </View>
          </Animated.View>

          <View className="mt-6 gap-3">
            {isLoading && !data && <EventFeedState isLoading message="Memuat acara…" />}
            {error && <EventFeedState message={error} onRetry={reload} />}
            {data && (
              <>
                <Text accessibilityRole="header" className="text-base font-bold text-fg">{data.total} acara</Text>
                {data.data.map((event, i) => (
                  <Animated.View key={event.id} entering={rise(stagger(i, 60))}>
                    <EventRow event={event} />
                  </Animated.View>
                ))}
                {data.data.length === 0 && <EventFeedState message="Belum ada acara yang cocok." />}
                {data.totalPages > 1 && (
                  <View className="mt-3 flex-row items-center justify-between gap-2">
                    <PressableScale
                      onPress={() => setPage(page - 1)}
                      disabled={page <= 1}
                      accessibilityRole="button"
                      accessibilityLabel="Halaman sebelumnya"
                      className={`h-12 w-12 items-center justify-center rounded-full bg-card ${page <= 1 ? 'opacity-40' : ''}`}>
                      <Icon name="chevron_left" size={22} />
                    </PressableScale>
                    <Text className="text-sm text-muted">Halaman {page} dari {data.totalPages}</Text>
                    <PressableScale
                      onPress={() => setPage(page + 1)}
                      disabled={page >= data.totalPages}
                      accessibilityRole="button"
                      accessibilityLabel="Halaman berikutnya"
                      className={`h-12 w-12 items-center justify-center rounded-full bg-card ${page >= data.totalPages ? 'opacity-40' : ''}`}>
                      <Icon name="chevron_right" size={22} />
                    </PressableScale>
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
