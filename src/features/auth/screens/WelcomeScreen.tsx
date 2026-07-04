import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { ProgressRail } from '@/features/requests/components/ProgressRail';
import { StatusPill } from '@/features/requests/components/StatusPill';
import { t } from '@/lib/i18n';
import type { UnauthedStackParamList } from '@/navigation/types';
// The welcome screen is intentionally always-dark (a branded hero), so it reads
// the dark token set directly for its chrome. The floating preview card uses
// the ACTIVE theme surface so its status pill + rail stay consistent.
import { darkColors as c, radius, shadow, useTheme } from '@/theme';

type Nav = NativeStackNavigationProp<UnauthedStackParamList, 'Welcome'>;

export function WelcomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.canvas,
        paddingTop: insets.top,
        paddingBottom: insets.bottom + 20,
        paddingHorizontal: 24,
      }}
    >
      {/* Soft radial indigo glow in the top corner (approximated with a large
          low-opacity accent disc bleeding off-screen). */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -160,
          right: -120,
          width: 320,
          height: 320,
          borderRadius: radius.pill,
          backgroundColor: c.accent,
          opacity: 0.22,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -60,
          right: -20,
          width: 180,
          height: 180,
          borderRadius: radius.pill,
          backgroundColor: c.accent,
          opacity: 0.18,
        }}
      />

      {/* Wordmark */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: radius.md,
            backgroundColor: c.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="home" size={18} color={c.canvas} />
        </View>
        <Text variant="title/app" style={{ color: c.ink }}>
          {t('common.appName')}
        </Text>
      </View>

      {/* Floating product preview card, tilted for depth. */}
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <View
          style={[
            {
              width: '86%',
              backgroundColor: colors.surface,
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: colors.hairline,
              padding: 18,
              gap: 12,
              transform: [{ rotate: '-3deg' }],
            },
            shadow.card,
            { shadowOpacity: 0.35, shadowRadius: 30, elevation: 16 },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Text
              variant="ui/label-strong"
              style={{ flex: 1, color: colors.ink }}
              numberOfLines={1}
            >
              {t('auth.welcomePreviewTitle')}
            </Text>
            <StatusPill status="IN_PROGRESS" />
          </View>
          <Text variant="mono/data" style={{ color: colors.sub }}>
            HAB-2048 · Building A · 4B
          </Text>
          <ProgressRail status="IN_PROGRESS" />
        </View>
      </View>

      {/* Headline + subtitle */}
      <View style={{ gap: 12, marginBottom: 28 }}>
        <Text variant="display/hero" style={{ color: c.ink, fontSize: 40, lineHeight: 44 }}>
          {t('auth.welcomeHeadlinePrefix')}
          <Text variant="display/hero" style={{ color: c.accent, fontSize: 40, lineHeight: 44 }}>
            {t('auth.welcomeHeadlineAccent')}
          </Text>
        </Text>
        <Text variant="body/lead" style={{ color: c.sub }}>
          {t('auth.welcomeSubtitleFull')}
        </Text>
      </View>

      {/* CTAs */}
      <View style={{ gap: 12 }}>
        <Pressable
          onPress={() => navigation.navigate('SignIn')}
          accessibilityRole="button"
          accessibilityLabel={t('auth.signIn')}
          // Static style so the accent fill always paints under NativeWind.
          style={{
            minHeight: 54,
            borderRadius: radius.button,
            backgroundColor: c.accent,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Text variant="ui/button" style={{ color: c.ink }}>
            {t('auth.signIn')}
          </Text>
          <Ionicons name="arrow-forward" size={18} color={c.ink} />
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('SignIn')}
          accessibilityRole="button"
          accessibilityLabel={t('auth.haveInvitation')}
          style={{
            minHeight: 54,
            borderRadius: radius.button,
            borderWidth: 1.5,
            borderColor: c.hairline,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="ui/button" style={{ color: c.ink }}>
            {t('auth.haveInvitation')}
          </Text>
        </Pressable>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            marginTop: 6,
          }}
        >
          <Ionicons name="shield-checkmark-outline" size={13} color={c.faint} />
          <Text variant="ui/tiny" style={{ color: c.faint }}>
            {t('auth.invitationNote')}
          </Text>
        </View>
      </View>
    </View>
  );
}
