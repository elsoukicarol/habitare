import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
import { useIsOnline } from '@/lib/network';
import { radius, useTheme } from '@/theme';

import { Text } from './Text';

const BACK_ONLINE_MS = 2000;

/**
 * Global connectivity banner rendered above the navigator. Slides in while
 * the device is offline and flashes a short "back online" confirmation on
 * reconnect.
 */
export function OfflineBanner() {
  const { colors } = useTheme();
  const isOnline = useIsOnline();
  const [visible, setVisible] = useState(!isOnline);
  const [showingRecovery, setShowingRecovery] = useState(false);
  const [slide] = useState(() => new Animated.Value(isOnline ? 0 : 1));
  const insets = useSafeAreaInsets();
  const wasOffline = useRef(!isOnline);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (!isOnline) {
      wasOffline.current = true;
      // Visibility is a timed sequence (slide in, hold, flash "back online",
      // slide out), not a pure function of `isOnline`. Deriving it during
      // render would change the banner's timing, so it stays in the effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowingRecovery(false);
      setVisible(true);
      Animated.timing(slide, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    } else if (wasOffline.current) {
      wasOffline.current = false;
      setShowingRecovery(true);
      timer = setTimeout(() => {
        Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
          setVisible(false);
          setShowingRecovery(false);
        });
      }, BACK_ONLINE_MS);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isOnline, slide]);

  if (!visible) return null;

  const bg = showingRecovery ? colors.ok : colors.ink;
  const icon = showingRecovery ? 'checkmark-circle' : 'cloud-offline-outline';
  const label = showingRecovery ? t('common.backOnline') : t('common.offlineTitle');

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: insets.top + 6,
        left: 20,
        right: 20,
        zIndex: 100,
        opacity: slide,
        transform: [
          { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) },
        ],
      }}
    >
      <View
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: bg,
          borderRadius: radius.pill,
          paddingVertical: 10,
          paddingHorizontal: 16,
        }}
      >
        <Ionicons name={icon} size={15} color={colors.surface} />
        <Text variant="ui/label-strong" style={{ color: colors.surface }}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}
