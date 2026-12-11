import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { T } from '@/constants/tixo';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Props = { title: string; children: ReactNode };

export function ExpandSection({ title, children }: Props) {
  const [open, setOpen] = useState(false);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: 200 }) }] }));

  return (
    <View className="overflow-hidden rounded-2xl border border-line bg-card">
      <PressableScale
        scaleTo={0.98}
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="min-h-14 flex-row items-center justify-between gap-3 px-4 py-3">
        <Text accessibilityRole="header" className="flex-1 text-lg font-extrabold text-fg">{title}</Text>
        <Animated.View style={chevron}>
          <Icon name="expand_more" size={24} color={T.muted} />
        </Animated.View>
      </PressableScale>
      {open && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} className="gap-3 border-t border-line p-4">
          {children}
        </Animated.View>
      )}
    </View>
  );
}
