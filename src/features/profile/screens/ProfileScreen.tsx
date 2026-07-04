import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { Card, HeroHeader, PickerSheet, Screen, Text } from '@/components/ui';
import { useLogout } from '@/features/auth/api';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { unregisterPushToken } from '@/features/devices/api';
import { i18n, t } from '@/lib/i18n';
import { radius, useTheme, type AppearanceMode } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export function ProfileScreen() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const user = useAuthStore(selectUser);
  const logout = useLogout();
  const { colors, mode, setMode } = useTheme();
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  const appearanceLabel: Record<AppearanceMode, string> = {
    system: t('profile.appearanceSystem'),
    light: t('profile.appearanceLight'),
    dark: t('profile.appearanceDark'),
  };

  if (!user) return <Screen />;

  const initials = getInitials(user.name);
  const prefs = user.notificationPrefs;
  const notificationSummary = prefs
    ? prefs.urgentOnly
      ? t('profile.urgentOnly')
      : prefs.pushEnabled
        ? t('profile.allEnabled')
        : t('profile.muted')
    : undefined;
  const confirmSignOut = () => {
    Alert.alert(t('auth.signOut'), t('profile.signOutConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.signOut'),
        style: 'destructive',
        onPress: async () => {
          await unregisterPushToken();
          logout.mutate();
        },
      },
    ]);
  };

  return (
    <Screen edges={[]} padding={0}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <HeroHeader
          style={{ paddingBottom: 44 }}
          leading={
            <Text variant="title/app" style={{ color: colors.onDark }}>
              {t('profile.title')}
            </Text>
          }
          actions={
            <Pressable
              onPress={() => navigation.navigate('ProfileNotifications')}
              accessibilityRole="button"
              accessibilityLabel={t('profile.settings')}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255, 255, 255, 0.12)',
                borderRadius: radius.pill,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="settings-outline" size={17} color={colors.onDark} />
            </Pressable>
          }
        />

        <View style={{ paddingHorizontal: 20, marginTop: -28, gap: 20 }}>
          {/* Identity card overlapping the header, avatar left + details right. */}
          <Card
            style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18 }}
          >
            <View style={{ width: 72, height: 72 }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: radius.pill,
                  borderWidth: 2,
                  borderColor: colors.accent,
                  backgroundColor: colors.surfaceAlt,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="display/stat-medium" style={{ color: colors.ink, fontSize: 26 }}>
                  {initials}
                </Text>
              </View>
              <View
                style={{
                  position: 'absolute',
                  bottom: -7,
                  alignSelf: 'center',
                  backgroundColor: colors.accent,
                  borderRadius: radius.pill,
                  paddingHorizontal: 9,
                  paddingVertical: 2,
                  borderWidth: 2,
                  borderColor: colors.surface,
                }}
              >
                <Text variant="ui/pill" style={{ color: colors.onDark }}>
                  {capitalize(t(`roles.${user.role}`, { defaultValue: user.role }))}
                </Text>
              </View>
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="display/card-title" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {user.name}
                </Text>
                <Pressable
                  onPress={() => navigation.navigate('ProfilePersonalDetails')}
                  accessibilityRole="button"
                  accessibilityLabel={t('profile.edit')}
                  hitSlop={8}
                >
                  <Ionicons name="create-outline" size={16} color={colors.accent} />
                </Pressable>
              </View>
              <Text variant="ui/tiny" style={{ color: colors.sub }} numberOfLines={1}>
                {user.email}
              </Text>
            </View>
          </Card>

          <View style={{ gap: 24 }}>
            <Section title={t('profile.sectionAccount')}>
              <NavRow
                icon="person-outline"
                label={t('profile.personalDetails')}
                onPress={() => navigation.navigate('ProfilePersonalDetails')}
              />
              <NavRow
                icon="notifications-outline"
                label={t('profile.notifications')}
                trailing={notificationSummary}
                onPress={() => navigation.navigate('ProfileNotifications')}
                isLast
              />
            </Section>

            <Section title={t('profile.sectionPreferences')}>
              <NavRow
                icon="contrast-outline"
                label={t('profile.appearance')}
                trailing={appearanceLabel[mode]}
                onPress={() => setAppearanceOpen(true)}
                isLast
              />
            </Section>

            {user.role === 'maintainer' ? (
              <Section title={t('profile.sectionManage')}>
                <NavRow
                  icon="receipt-outline"
                  label={t('profile.expenses')}
                  onPress={() => navigation.navigate('MaintainerExpenses')}
                />
                <NavRow
                  icon="mail-outline"
                  label={t('profile.invitations')}
                  onPress={() => navigation.navigate('MaintainerInvitations')}
                  isLast
                />
              </Section>
            ) : null}

            <Section title={t('profile.sectionSecurity')}>
              <NavRow
                icon="shield-outline"
                label={t('profile.passwordSignIn')}
                onPress={() =>
                  Alert.alert(t('profile.comingSoonTitle'), t('profile.comingSoonBody'))
                }
                isLast
              />
            </Section>

            <Section title={t('profile.sectionHelp')}>
              <NavRow
                icon="help-circle-outline"
                label={t('profile.supportFaqs')}
                onPress={() =>
                  Alert.alert(t('profile.comingSoonTitle'), t('profile.comingSoonBody'))
                }
              />
              <NavRow
                icon="log-out-outline"
                iconBackground={colors.dangerSoft}
                iconColor={colors.danger}
                label={t('auth.signOut')}
                labelColor={colors.danger}
                onPress={confirmSignOut}
                hideChevron
                isLast
              />
            </Section>

            <Text variant="ui/tiny" style={{ textAlign: 'center', marginTop: 12 }}>
              {t('common.appName')} · v0.1.0 · {i18n.locale.toUpperCase()}
            </Text>
          </View>
        </View>
      </ScrollView>

      <PickerSheet<AppearanceMode>
        visible={appearanceOpen}
        title={t('profile.appearanceTitle')}
        selectedValue={mode}
        options={[
          { value: 'system', label: appearanceLabel.system },
          { value: 'light', label: appearanceLabel.light },
          { value: 'dark', label: appearanceLabel.dark },
        ]}
        onSelect={(v) => {
          setMode(v);
          setAppearanceOpen(false);
        }}
        onCancel={() => setAppearanceOpen(false)}
      />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <View style={{ paddingBottom: 8, paddingLeft: 4 }}>
        <Text variant="eyebrow">{title}</Text>
      </View>
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        {children}
      </Card>
    </View>
  );
}

function NavRow({
  icon,
  label,
  trailing,
  onPress,
  isLast,
  hideChevron,
  iconBackground,
  iconColor,
  labelColor,
}: {
  icon: IconName;
  label: string;
  trailing?: string;
  onPress: () => void;
  isLast?: boolean;
  hideChevron?: boolean;
  iconBackground?: string;
  iconColor?: string;
  labelColor?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.hairline,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.lg,
          backgroundColor: iconBackground ?? colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={16} color={iconColor ?? colors.ink} />
      </View>
      <Text
        variant="ui/label"
        style={{ flex: 1, color: labelColor ?? colors.ink }}
        numberOfLines={1}
      >
        {label}
      </Text>
      {trailing ? (
        <Text variant="ui/tiny" style={{ color: colors.sub }}>
          {trailing}
        </Text>
      ) : null}
      {hideChevron ? null : <Ionicons name="chevron-forward" size={14} color={colors.sub} />}
    </Pressable>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toUpperCase();
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1);
}
