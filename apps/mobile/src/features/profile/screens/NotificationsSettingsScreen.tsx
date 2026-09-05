import { useState } from 'react';
import { ScrollView, Switch } from 'react-native';

import { isApiError } from '@/api/errors';
import { Banner, Button, ListGroup, ListRow, Screen } from '@/components/ui';
import { useUpdateMe } from '@/features/auth/api';
import { selectUser, useAuthStore } from '@/features/auth/store';
import { t } from '@/lib/i18n';
import { useTheme } from '@/theme';

const DEFAULT_PREFS = {
  pushEnabled: true,
  urgentOnly: false,
  emailEnabled: true,
};

export function NotificationsSettingsScreen() {
  const { colors } = useTheme();
  const user = useAuthStore(selectUser);
  const updateMe = useUpdateMe();
  const [prefs, setPrefs] = useState(user?.notificationPrefs ?? DEFAULT_PREFS);

  if (!user) return <Screen />;

  const dirty = JSON.stringify(prefs) !== JSON.stringify(user.notificationPrefs ?? DEFAULT_PREFS);

  const save = () => updateMe.mutate({ notificationPrefs: prefs });

  const prefSwitch = (
    value: boolean,
    onValueChange: (v: boolean) => void,
    label: string,
    disabled?: boolean,
  ) => (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={label}
      trackColor={{ false: colors.hairline, true: colors.accent }}
    />
  );

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ gap: 20, paddingVertical: 12 }}
        contentInsetAdjustmentBehavior="automatic"
      >
        {updateMe.isError && isApiError(updateMe.error) ? (
          <Banner tone="danger" message={updateMe.error.message} />
        ) : null}

        <ListGroup>
          <ListRow
            title={t('profile.pushEnabled')}
            subtitle={t('profile.pushEnabledHint')}
            trailing={prefSwitch(
              prefs.pushEnabled,
              (v) => setPrefs({ ...prefs, pushEnabled: v }),
              t('profile.pushEnabled'),
            )}
          />
          <ListRow
            title={t('profile.urgentOnly')}
            subtitle={t('profile.urgentOnlyHint')}
            trailing={prefSwitch(
              prefs.urgentOnly,
              (v) => setPrefs({ ...prefs, urgentOnly: v }),
              t('profile.urgentOnly'),
              !prefs.pushEnabled,
            )}
          />
          <ListRow
            title={t('profile.emailEnabled')}
            subtitle={t('profile.emailEnabledHint')}
            trailing={prefSwitch(
              prefs.emailEnabled,
              (v) => setPrefs({ ...prefs, emailEnabled: v }),
              t('profile.emailEnabled'),
            )}
          />
        </ListGroup>

        <Button
          label={t('common.save')}
          variant="primary"
          onPress={save}
          loading={updateMe.isPending}
          disabled={!dirty}
          fullWidth
        />
      </ScrollView>
    </Screen>
  );
}
