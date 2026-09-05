import { View } from 'react-native';

import { Skeleton } from '@/components/ui';
import { radius, useTheme } from '@/theme';

export function RequestCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.lineSoft,
      }}
    >
      <Skeleton width={40} height={40} borderRadius={radius.input} />
      <View style={{ flex: 1, gap: 6 }}>
        <Skeleton width="70%" height={14} />
        <Skeleton width="45%" height={10} />
      </View>
      <Skeleton width={64} height={18} borderRadius={radius.pill} />
    </View>
  );
}

export function RequestCardSkeletonList({ count = 6 }: { count?: number }) {
  return (
    <View>
      {Array.from({ length: count }).map((_, i) => (
        <RequestCardSkeleton key={i} />
      ))}
    </View>
  );
}
