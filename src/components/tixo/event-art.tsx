import { useState } from 'react';
import { Image, View } from 'react-native';

import { T } from '@/constants/tixo';

import { Icon } from './icon';

export function EventArt({ uri }: { uri?: string | null }) {
  const [failedUri, setFailedUri] = useState<string>();
  const hasImage = !!uri && uri !== failedUri;

  return (
    <View className="absolute inset-0 items-center justify-center overflow-hidden bg-card" accessible={false}>
      {hasImage ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          className="absolute inset-0 h-full w-full"
          accessible={false}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <View className="h-20 w-20 items-center justify-center rounded-full bg-accent-soft">
          <Icon name="confirmation_number" size={34} color={T.accent} />
        </View>
      )}
    </View>
  );
}
