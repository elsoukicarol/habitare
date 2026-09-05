import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { isApiError } from '@/api/errors';
import { t } from '@/lib/i18n';
import { useIsOnline } from '@/lib/network';
import { radius, useTheme } from '@/theme';

import { Button } from './Button';
import { Text } from './Text';

export type ErrorStateProps = {
  /** The query/mutation error; used to pick offline vs server copy. */
  error?: unknown;
  onRetry?: () => void;
  /** Compact variant for inline sections instead of full-screen centering. */
  compact?: boolean;
};

/**
 * Shared failure state for queries. Distinguishes "you're offline" (device
 * has no connection, or the request never reached the server) from a real
 * server-side error, and always offers a retry.
 */
export function ErrorState({ error, onRetry, compact = false }: ErrorStateProps) {
  const { colors } = useTheme();
  const isOnline = useIsOnline();
  const offline = !isOnline || (isApiError(error) && error.isNetwork);

  const icon = offline ? 'cloud-offline-outline' : 'alert-circle-outline';
  const title = offline ? t('common.offlineTitle') : t('common.errorTitle');
  const body = offline ? t('common.offlineBody') : t('common.errorBody');

  return (
    <View
      style={{
        flex: compact ? undefined : 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 10,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          backgroundColor: offline ? colors.lineSoft : colors.dangerSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 4,
        }}
      >
        <Ionicons name={icon} size={26} color={offline ? colors.sub : colors.danger} />
      </View>
      <Text variant="display/card-title" style={{ color: colors.ink, textAlign: 'center' }}>
        {title}
      </Text>
      <Text variant="body/small" style={{ textAlign: 'center', maxWidth: 280 }}>
        {body}
      </Text>
      {onRetry ? (
        <View style={{ marginTop: 8 }}>
          <Button label={t('common.retry')} variant="secondary" size="md" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}
