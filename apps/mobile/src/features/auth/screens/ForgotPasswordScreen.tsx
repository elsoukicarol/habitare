import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { isApiError } from '@/api/errors';
import { Banner, Button, Input, Screen, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { useForgotPassword } from '../api';
import { type ForgotPasswordInput, forgotPasswordSchema } from '../schemas';

export function ForgotPasswordScreen() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const forgot = useForgotPassword();

  const { control, handleSubmit } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
    mode: 'onBlur',
  });

  const onSubmit = handleSubmit((values) => {
    forgot.mutate(values);
  });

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
              <Ionicons name="key-outline" size={24} color={colors.accent} />
            </View>
            <View style={{ gap: 8 }}>
              <Text variant="display/section">{t('auth.forgotPasswordTitle')}</Text>
              <Text variant="body/default" style={{ color: colors.sub }}>
                {t('auth.forgotPasswordSubtitle')}
              </Text>
            </View>
          </View>

          {forgot.isSuccess ? <Banner tone="ok" message={t('auth.resetSent')} /> : null}

          {forgot.isError && isApiError(forgot.error) ? (
            <Banner tone="danger" message={forgot.error.message} />
          ) : null}

          <View style={{ gap: 20 }}>
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <Input
                  label={t('auth.email')}
                  placeholder={t('auth.emailPlaceholder')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  editable={!forgot.isPending && !forgot.isSuccess}
                  accessibilityLabel={t('auth.email')}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                />
              )}
            />

            <Button
              variant="accent"
              label={forgot.isSuccess ? t('common.back') : t('auth.sendInstructions')}
              onPress={() => (forgot.isSuccess ? navigation.goBack() : onSubmit())}
              loading={forgot.isPending}
              fullWidth
            />

            {!forgot.isSuccess ? (
              <Pressable
                onPress={() => navigation.goBack()}
                accessibilityRole="link"
                accessibilityLabel={t('common.back')}
                hitSlop={8}
                style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text variant="ui/label-strong" style={{ color: colors.sub }}>
                  {t('common.back')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
