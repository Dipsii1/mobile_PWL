import { useFocusEffect } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { PAGE_ENTER_EASING } from '@/constants/tixo';

// Layar tab tetap ter-mount saat pindah tab, jadi animasinya diputar ulang tiap tab difokuskan.
export function TabFade({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(1);

  useFocusEffect(
    useCallback(() => {
      if (reduceMotion) return;
      shown.set(0);
      shown.set(withTiming(1, { duration: 500, easing: PAGE_ENTER_EASING }));
    }, [reduceMotion, shown]),
  );

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * 12 }],
  }));

  return (
    <Animated.View style={style} className="flex-1 bg-page">
      {children}
    </Animated.View>
  );
}
