import { ActivityIndicator, Text, View } from 'react-native';

import { T } from '@/constants/tixo';

import { PressableScale } from './pressable-scale';

type Props = {
  isLoading?: boolean;
  message: string;
  onRetry?: () => void;
};

export function EventFeedState({ isLoading, message, onRetry }: Props) {
  return (
    <View className="items-center gap-3 rounded-3xl border border-line bg-card px-5 py-8">
      {isLoading && <ActivityIndicator color={T.accent} />}
      <Text accessibilityRole="text" accessibilityLiveRegion="polite" className="text-center text-sm text-muted">
        {message}
      </Text>
      {onRetry && (
        <PressableScale
          onPress={onRetry}
          accessibilityRole="button"
          className="min-h-12 justify-center rounded-full bg-accent px-5">
          <Text className="font-bold text-on-accent">Coba lagi</Text>
        </PressableScale>
      )}
    </View>
  );
}
