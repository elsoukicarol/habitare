import { useRoute } from '@react-navigation/native';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

export function PlaceholderScreen() {
  const route = useRoute();
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <Text variant="display/screen-title">{route.name}</Text>
        <Text variant="body/default" style={{ marginTop: 8 }}>
          Screen stub — implemented in the phase that owns it.
        </Text>
      </View>
    </SafeAreaView>
  );
}
