import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { ScrollView, View } from 'react-native';

import { Button, Chip, ListGroup, ListRow, Pill, Screen, Text } from '@/components/ui';
import { useLogout } from '@/features/auth/api';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { unregisterPushToken } from '@/features/devices/api';
import { Alert } from '@/lib/alert';
import { i18n, t } from '@/lib/i18n';
import { radius, useTheme, type AppearanceMode } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export function ProfileScreen() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const user = useAuthStore(selectUser);
  const logout = useLogout();
  const { colors, mode, setMode } = useTheme();

  const appearanceOptions: { value: AppearanceMode; label: string }[] = [
    { value: 'system', label: t('profile.appearanceSystem') },
    { value: 'light', label: t('profile.appearanceLight') },
    { value: 'dark', label: t('profile.appearanceDark') },
  ];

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
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 12, paddingHorizontal: 20 }}>
          <View
            style={{
              width: 84,
              height: 84,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.hairline,
              backgroundColor: colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="display/stat-medium">{initials}</Text>
          </View>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Text variant="display/section" numberOfLines={1}>
              {user.name}
            </Text>
            <Pill label={capitalize(t(`roles.${user.role}`, { defaultValue: user.role }))} />
            <Text variant="ui/tiny" style={{ color: colors.sub }} numberOfLines={1}>
              {user.email}
            </Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 28, gap: 28 }}>
          <Section title={t('profile.appearance')}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {appearanceOptions.map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={mode === option.value}
                  onPress={() => setMode(option.value)}
                  accessibilityLabel={option.label}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
          </Section>

          <Section title={t('profile.sectionAccount')}>
            <ListGroup>
              <ListRow
                title={t('profile.personalDetails')}
                subtitle={t('profile.personalDetailsSubtitle')}
                leading={<RowIcon name="person-outline" />}
                chevron
                onPress={() => navigation.navigate('ProfilePersonalDetails')}
              />
              <ListRow
                title={t('profile.notifications')}
                leading={<RowIcon name="notifications-outline" />}
                trailing={
                  notificationSummary ? (
                    <Text variant="ui/tiny" style={{ color: colors.sub }}>
                      {notificationSummary}
                    </Text>
                  ) : undefined
                }
                chevron
                onPress={() => navigation.navigate('ProfileNotifications')}
              />
            </ListGroup>
          </Section>

          {user.role === 'maintainer' ? (
            <Section title={t('profile.sectionManage')}>
              <ListGroup>
                <ListRow
                  title={t('profile.expenses')}
                  leading={<RowIcon name="receipt-outline" />}
                  chevron
                  onPress={() => navigation.navigate('MaintainerExpenses')}
                />
                <ListRow
                  title={t('profile.invitations')}
                  leading={<RowIcon name="mail-outline" />}
                  chevron
                  onPress={() => navigation.navigate('MaintainerInvitations')}
                />
              </ListGroup>
            </Section>
          ) : null}

          <Button
            label={t('auth.signOut')}
            variant="danger"
            fullWidth
            leftIcon={<Ionicons name="log-out-outline" size={18} color={colors.surface} />}
            onPress={confirmSignOut}
          />

          <Text variant="ui/tiny" style={{ textAlign: 'center' }}>
            {t('common.appName')} · v0.1.0 · {i18n.locale.toUpperCase()}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ paddingLeft: 4 }}>
        <Text variant="eyebrow">{title}</Text>
      </View>
      {children}
    </View>
  );
}

function RowIcon({ name }: { name: IconName }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: radius.input,
        backgroundColor: colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={name} size={17} color={colors.ink} />
    </View>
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
