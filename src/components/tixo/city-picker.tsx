import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/constants/tixo';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Props = {
  visible: boolean;
  cities: string[];
  selected: string;
  onSelect: (city: string) => void;
  onClose: () => void;
};

// Lembar bawah pemilih kota; string kosong = semua kota.
export function CityPicker({ visible, cities, selected, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const options = ['', ...cities];

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/60" onPress={onClose} accessibilityLabel="Tutup pilihan kota" />
      <View
        accessibilityViewIsModal
        className="max-h-[70%] rounded-t-[28px] border-t border-line bg-card"
        style={{ paddingBottom: insets.bottom + 12 }}>
        <View className="items-center pt-3">
          <View className="h-1 w-10 rounded-full bg-line" />
        </View>
        <Text accessibilityRole="header" className="px-5 pb-2 pt-4 text-lg font-extrabold text-fg">
          Pilih kota
        </Text>
        <ScrollView contentContainerClassName="px-3 pb-2">
          {options.map((city) => {
            const active = city === selected;
            return (
              <PressableScale
                key={city || 'all'}
                scaleTo={0.98}
                onPress={() => {
                  onSelect(city);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={`min-h-12 flex-row items-center gap-3 rounded-2xl px-3 ${active ? 'bg-accent-soft' : ''}`}>
                <Icon name={city ? 'location_on' : 'public'} size={20} color={active ? T.glow : T.muted} />
                <Text className={`flex-1 text-[15px] font-semibold ${active ? 'text-glow' : 'text-fg'}`}>
                  {city || 'Semua kota'}
                </Text>
                {active && <Icon name="check" size={20} color={T.glow} />}
              </PressableScale>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
