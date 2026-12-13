import { Image, type ImageSourcePropType, View } from 'react-native';

// Logo bank/e-wallet memakai warna asli (banyak yang bertulisan hitam), jadi perlu alas putih di tema gelap.
export function PaymentLogo({ source }: { source: ImageSourcePropType }) {
  return (
    <View className="h-10 w-16 items-center justify-center rounded-lg px-1.5" style={{ backgroundColor: '#FFFFFF' }}>
      <Image source={source} accessibilityIgnoresInvertColors resizeMode="contain" style={{ width: '100%', height: 24 }} />
    </View>
  );
}
