import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { isApiError } from '@/api/errors';
import { Banner, Button, Card, ErrorState, Input, Pill, Screen, Text } from '@/components/ui';
import { registerPushToken } from '@/features/devices/api';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useAcceptInvitation, useInvitationByToken } from '../api';
import { type AcceptInvitationInput, acceptInvitationSchema } from '../schemas';
import { selectRole, useAuthStore } from '../store';
import { useAuthLinkScreen } from '../useAuthLinkScreen';

type RouteT = RouteProp<RootStackParamList, 'InvitationAccept'>;

export function InvitationAcceptScreen() {
  const route = useRoute<RouteT>();
  const token = route.params.token;
  const preview = useInvitationByToken(token);
  const accept = useAcceptInvitation(token);
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  // Reached by deep link from any auth state; the hook drops whichever session
  // was live (this flow creates a different account) and knows where to go next.
  const { signedOutByLink, exit } = useAuthLinkScreen();
  const role = useAuthStore(selectRole);

  // Accepting signs the new account in, which swaps the root screen underneath
  // us and drops the route we came from — so this screen has to hand over to
  // the new role's root itself instead of waiting to be unmounted.
  useEffect(() => {
    if (accept.isSuccess && role !== null) exit();
  }, [accept.isSuccess, role, exit]);

  const { control, handleSubmit } = useForm<AcceptInvitationInput>({
    resolver: zodResolver(acceptInvitationSchema),
    defaultValues: { name: '', password: '', confirmPassword: '' },
    mode: 'onBlur',
  });

  const onSubmit = handleSubmit((values) => {
    accept.mutate(values, {
      onSuccess: () => {
        void registerPushToken();
      },
    });
  });

  if (preview.isLoading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      </Screen>
    );
  }

  if (preview.isError) {
    return (
      <Screen>
        <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
      </Screen>
    );
  }

  const inv = preview.data;
  const buildingName = inv?.building?.name;
  const unitNumber = inv?.unit?.number;
  const inviterName = inv?.inviter?.name;

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ gap: 24 }}>
            <View style={{ gap: 16 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius.lg,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="mail-open-outline" size={24} color={colors.accent} />
              </View>
              <Text variant="display/section">{t('auth.invitationTitle')}</Text>
            </View>

            {inv ? (
              <Card>
                <View style={{ gap: 6 }}>
                  {inviterName ? (
                    <Text variant="body/default" style={{ color: colors.sub }}>
                      {t('auth.invitationFrom', { name: inviterName })}
                    </Text>
                  ) : null}
                  {buildingName ? (
                    <Text variant="display/card-title">
                      {t('auth.invitationToBuilding', { building: buildingName })}
                    </Text>
                  ) : null}
                  {unitNumber ? (
                    <Text variant="body/small">
                      {t('auth.invitationToUnit', { unit: unitNumber })}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', marginTop: 8 }}>
                    <Pill
                      tone="accent"
                      label={t('auth.invitationRole', {
                        role: t(`roles.${inv.role}`),
                      })}
                    />
                  </View>
                </View>
              </Card>
            ) : null}

            {signedOutByLink ? (
              <Banner tone="info" message={t('auth.signedOutForInvitation')} />
            ) : null}

            {accept.isError && isApiError(accept.error) ? (
              <Banner tone="danger" message={accept.error.message} />
            ) : null}

            <View style={{ gap: 18 }}>
              <Controller
                control={control}
                name="name"
                render={({ field, fieldState }) => (
                  <Input
                    label={t('auth.fullName')}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    autoComplete="name"
                    textContentType="name"
                    editable={!accept.isPending}
                    accessibilityLabel={t('auth.fullName')}
                    error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                  />
                )}
              />
              <Controller
                control={control}
                name="password"
                render={({ field, fieldState }) => (
                  <Input
                    label={t('auth.newPassword')}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    secureTextEntry={!visible}
                    autoCapitalize="none"
                    autoComplete="password-new"
                    textContentType="newPassword"
                    editable={!accept.isPending}
                    accessibilityLabel={t('auth.newPassword')}
                    error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                    rightAction={{
                      label: visible ? t('common.hide') : t('common.show'),
                      onPress: () => setVisible((v) => !v),
                    }}
                  />
                )}
              />
              <Controller
                control={control}
                name="confirmPassword"
                render={({ field, fieldState }) => (
                  <Input
                    label={t('auth.confirmPassword')}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    secureTextEntry={!visible}
                    autoCapitalize="none"
                    editable={!accept.isPending}
                    accessibilityLabel={t('auth.confirmPassword')}
                    error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                  />
                )}
              />

              <Button
                variant="accent"
                label={t('auth.createAccount')}
                onPress={onSubmit}
                loading={accept.isPending}
                fullWidth
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
