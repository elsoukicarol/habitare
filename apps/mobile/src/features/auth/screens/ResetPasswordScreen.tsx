import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { isApiError } from '@/api/errors';
import { Banner, Button, Input, Screen, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { RootStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useResetPassword } from '../api';
import { type ResetPasswordInput, resetPasswordSchema } from '../schemas';
import { useAuthLinkScreen } from '../useAuthLinkScreen';

type RouteT = RouteProp<RootStackParamList, 'ResetPassword'>;

export function ResetPasswordScreen() {
  const route = useRoute<RouteT>();
  const { colors } = useTheme();
  const reset = useResetPassword();
  const [visible, setVisible] = useState(false);
  // Reached by deep link from any auth state; the hook drops the live session
  // (a completed reset invalidates it anyway) and knows where to send us back.
  const { signedOutByLink, exit } = useAuthLinkScreen();

  const { control, handleSubmit } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
    mode: 'onBlur',
  });

  const onSubmit = handleSubmit((values) => {
    reset.mutate({ ...values, token: route.params.token });
  });

  const errorMessage =
    reset.isError && isApiError(reset.error)
      ? reset.error.isValidation || reset.error.isNotFound
        ? t('auth.invalidResetToken')
        : reset.error.message
      : null;

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, justifyContent: 'center', gap: 28 }}>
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
              <Ionicons name="lock-closed-outline" size={24} color={colors.accent} />
            </View>
            <View style={{ gap: 8 }}>
              <Text variant="display/section">{t('auth.resetPasswordTitle')}</Text>
              <Text variant="body/default" style={{ color: colors.sub }}>
                {t('auth.resetPasswordSubtitle')}
              </Text>
            </View>
          </View>

          {signedOutByLink && !reset.isSuccess ? (
            <Banner tone="info" message={t('auth.signedOutForReset')} />
          ) : null}

          {reset.isSuccess ? <Banner tone="ok" message={t('auth.resetSuccess')} /> : null}

          {errorMessage ? <Banner tone="danger" message={errorMessage} /> : null}

          <View style={{ gap: 20 }}>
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
                  editable={!reset.isPending && !reset.isSuccess}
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
                  editable={!reset.isPending && !reset.isSuccess}
                  accessibilityLabel={t('auth.confirmPassword')}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                />
              )}
            />

            <Button
              variant="accent"
              label={reset.isSuccess ? t('auth.signIn') : t('common.save')}
              onPress={() => (reset.isSuccess ? exit() : onSubmit())}
              loading={reset.isPending}
              fullWidth
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
