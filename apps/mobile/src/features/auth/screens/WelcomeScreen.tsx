import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, HeroHeader, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { UnauthedStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

type Nav = NativeStackNavigationProp<UnauthedStackParamList, 'Welcome'>;

export function WelcomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {/* Immersive teal hero — the branded entry. Fills the screen down to the
          footer; everything on it reads on `onDark`. */}
      <HeroHeader style={{ flex: 1, paddingBottom: 32 }}>
        <View style={{ flex: 1, justifyContent: 'space-between', gap: 32 }}>
          {/* Wordmark */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.lg,
                backgroundColor: colors.onDark,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="home" size={20} color={colors.accent} />
            </View>
            <Text variant="display/section" style={{ color: colors.onDark }}>
              {t('common.appName')}
            </Text>
          </View>

          {/* Value proposition */}
          <View style={{ gap: 14 }}>
            <Text
              variant="display/hero"
              style={{ color: colors.onDark, fontSize: 40, lineHeight: 44 }}
            >
              {t('auth.welcomeHeadlinePrefix')}
              {t('auth.welcomeHeadlineAccent')}
            </Text>
            <Text variant="body/lead" style={{ color: colors.onDarkMuted }}>
              {t('auth.welcomeSubtitleFull')}
            </Text>
          </View>
        </View>
      </HeroHeader>

      {/* Actions on canvas — one primary accent action, one quiet link. */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: insets.bottom + 20,
          gap: 8,
        }}
      >
        <Button
          variant="accent"
          label={t('auth.getStarted')}
          fullWidth
          rightIcon={<Ionicons name="arrow-forward" size={18} color={colors.surface} />}
          onPress={() => navigation.navigate('SignIn')}
          accessibilityLabel={t('auth.getStarted')}
        />

        <Pressable
          onPress={() => navigation.navigate('SignIn')}
          accessibilityRole="link"
          accessibilityLabel={t('auth.signIn')}
          hitSlop={8}
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="ui/label-strong" style={{ color: colors.accent }}>
            {t('auth.signIn')}
          </Text>
        </Pressable>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            marginTop: 4,
          }}
        >
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.faint} />
          <Text variant="ui/tiny" style={{ color: colors.faint }}>
            {t('auth.invitationNote')}
          </Text>
        </View>
      </View>
    </View>
  );
}
