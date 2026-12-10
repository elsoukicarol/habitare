import { View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { DEMO_ACCOUNTS, type DemoRole } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

/**
 * "Try the demo" block for the sign-in screen: one-tap sign-in as each seeded
 * role, with the credentials spelled out for anyone who'd rather type them.
 */
export function DemoSignInPanel({
  onSignIn,
  pendingRole,
  disabled,
}: {
  onSignIn: (role: DemoRole) => void;
  pendingRole: DemoRole | null;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const roles: { role: DemoRole; label: string }[] = [
    { role: 'tenant', label: t('demo.asTenant') },
    { role: 'maintainer', label: t('demo.asMaintainer') },
  ];

  return (
    <View
      style={{
        gap: 12,
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
      }}
      testID="demo-signin"
    >
      <Text variant="display/card-title" style={{ color: colors.ink }}>
        {t('demo.tryTitle')}
      </Text>
      <Text variant="body/small" style={{ color: colors.sub }}>
        {t('demo.tryBody')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {roles.map(({ role, label }) => (
          <View key={role} style={{ flex: 1 }}>
            <Button
              variant="accent"
              label={label}
              onPress={() => onSignIn(role)}
              loading={pendingRole === role}
              disabled={disabled}
              fullWidth
              accessibilityLabel={t('demo.signInAs', { role: label })}
            />
          </View>
        ))}
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="body/small" style={{ color: colors.sub }} selectable>
          {t('demo.credentialsTenant', { email: DEMO_ACCOUNTS.tenant.email })}
        </Text>
        <Text variant="body/small" style={{ color: colors.sub }} selectable>
          {t('demo.credentialsMaintainer', { email: DEMO_ACCOUNTS.maintainer.email })}
        </Text>
        <Text variant="body/small" style={{ color: colors.sub }} selectable>
          {t('demo.credentialsPassword', { password: DEMO_ACCOUNTS.tenant.password })}
        </Text>
      </View>
    </View>
  );
}
