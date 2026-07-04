import { StyleSheet, View, type ViewProps } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export type ScreenProps = ViewProps & {
  edges?: Edge[];
  scroll?: boolean;
  background?: string;
  /** Horizontal padding; default 20. Pass 0 for full-bleed screens. */
  padding?: number;
};

export function Screen({
  edges = ['top', 'bottom'],
  background,
  padding = 20,
  style,
  children,
  ...rest
}: ScreenProps) {
  const { colors } = useTheme();
  const bg = background ?? colors.canvas;
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: bg }]} edges={edges}>
      <View style={[styles.flex, { paddingHorizontal: padding }, style]} {...rest}>
        {children}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
