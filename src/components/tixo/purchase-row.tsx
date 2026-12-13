import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { T } from '@/constants/tixo';
import { formatEventSchedule } from '@/lib/event';

import { EventArt } from './event-art';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Props = {
  event: { title: string; start_at: string; thumbnail: string | null; banner: string | null; venue: { name: string } };
  count: number;
  status: { label: string; color: string };
  onPress?: () => void;
  accessibilityLabel?: string;
  expanded?: boolean;
  children?: ReactNode;
};

// Baris pembelian (poster + info acara + status) untuk tab Tiket aktif dan Daftar transaksi.
export function PurchaseRow({ event, count, status, onPress, accessibilityLabel, expanded, children }: Props) {
  return (
    <View className="border-b border-line py-5">
      <PressableScale
        scaleTo={0.98}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        accessibilityLabel={accessibilityLabel}
        className="flex-row gap-4">
        <View className="w-[88px] overflow-hidden rounded-2xl border border-line" style={{ aspectRatio: 3 / 4 }}>
          <EventArt uri={event.thumbnail || event.banner} />
        </View>
        <View className="flex-1 gap-1.5">
          <Text numberOfLines={2} className="text-base font-extrabold uppercase leading-5 text-fg">{event.title}</Text>
          <View className="flex-row items-center gap-1.5">
            <Icon name="location_on" size={16} color={T.muted} />
            <Text numberOfLines={1} className="flex-1 text-sm text-fg">{event.venue.name}</Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Icon name="confirmation_number" size={16} color={T.muted} />
            <Text className="text-sm text-fg">Tiket ({count})</Text>
          </View>
          <Text className="text-sm text-muted">{formatEventSchedule(event.start_at)}</Text>
          <Text className="mt-1 self-end text-sm font-bold" style={{ color: status.color }}>{status.label}</Text>
        </View>
      </PressableScale>
      {children}
    </View>
  );
}
