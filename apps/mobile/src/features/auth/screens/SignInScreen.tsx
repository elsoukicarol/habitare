import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { isApiError } from '@/api/errors';
import { Button, Input, Screen, Text } from '@/components/ui';
import { LockoutBanner } from '@/features/auth/components/LockoutBanner';
import { DemoSignInPanel } from '@/features/demo/DemoSignInPanel';
import { registerPushToken } from '@/features/devices/api';
import { DEMO_ACCOUNTS, DEMO_ENABLED, type DemoRole } from '@/lib/demo';
import { t } from '@/lib/i18n';
import type { UnauthedStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useLogin } from '../api';
import { type LoginInput, loginSchema } from '../schemas';

type Nav = NativeStackNavigationProp<UnauthedStackParamList, 'SignIn'>;

export function SignInScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const login = useLogin();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [lockoutUntil, setLockoutUntil] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { control, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onBlur',
  });

  const [demoRole, setDemoRole] = useState<DemoRole | null>(null);

  const signIn = (values: LoginInput) => {
    setSubmitError(null);
    login.mutate(
      { ...values, rememberMe },
      {
        onSettled: () => setDemoRole(null),
        onSuccess: () => {
          setLockoutUntil(null);
          void registerPushToken();
        },
        onError: (err) => {
          if (isApiError(err) && err.isLocked && err.lockoutUntil) {
            setLockoutUntil(err.lockoutUntil);
            return;
          }
          if (isApiError(err) && err.statusCode === 401) {
            setSubmitError(t('auth.invalidCredentials'));
            return;
          }
          setSubmitError(isApiError(err) ? err.message : t('common.unknownError'));
        },
      },
    );
  };

  const onSubmit = handleSubmit(signIn);

  const signInAsDemo = (role: DemoRole) => {
    setDemoRole(role);
    signIn(DEMO_ACCOUNTS[role]);
  };

  const submitDisabled = login.isPending || (!formState.isValid && formState.submitCount > 0);

  return (
    <Screen background={colors.canvas}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingVertical: 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header: accent brand tile + Clash title + warm subtitle. */}
          <View style={{ gap: 14, marginBottom: 32 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: radius.lg,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="home" size={24} color={colors.surface} />
            </View>
            <Text variant="display/hero" style={{ color: colors.ink }}>
              {t('auth.signIn')}
            </Text>
            <Text variant="body/lead" style={{ color: colors.sub }}>
              {t('auth.signInSubtitleWarm')}
            </Text>
          </View>

          {DEMO_ENABLED ? (
            <View style={{ marginBottom: 24 }}>
              <DemoSignInPanel
                onSignIn={signInAsDemo}
                pendingRole={demoRole}
                disabled={login.isPending}
              />
            </View>
          ) : null}

          {lockoutUntil ? (
            <View style={{ marginBottom: 20 }}>
              <LockoutBanner lockoutUntil={lockoutUntil} />
            </View>
          ) : null}

          <View style={{ gap: 18 }}>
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
                  textContentType="emailAddress"
                  accessibilityLabel={t('auth.email')}
                  editable={!login.isPending}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                  returnKeyType="next"
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <Input
                  label={t('auth.password')}
                  placeholder={t('auth.passwordPlaceholder')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  secureTextEntry={!passwordVisible}
                  autoComplete="password"
                  textContentType="password"
                  accessibilityLabel={t('auth.password')}
                  editable={!login.isPending}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                  returnKeyType="go"
                  onSubmitEditing={onSubmit}
                  rightAction={{
                    icon: passwordVisible ? 'eye-outline' : 'eye-off-outline',
                    label: passwordVisible ? t('common.hide') : t('common.show'),
                    onPress: () => setPasswordVisible((v) => !v),
                    accessibilityLabel: passwordVisible ? t('common.hide') : t('common.show'),
                  }}
                />
              )}
            />

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Pressable
                onPress={() => setRememberMe((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
                accessibilityLabel={t('auth.rememberMe')}
                hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: radius.sm,
                    borderWidth: rememberMe ? 0 : 1.5,
                    borderColor: colors.hairline,
                    backgroundColor: rememberMe ? colors.accent : colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {rememberMe ? (
                    <Ionicons name="checkmark" size={13} color={colors.surface} />
                  ) : null}
                </View>
                <Text variant="ui/label" style={{ color: colors.sub }}>
                  {t('auth.rememberMe')}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate('ForgotPassword')}
                hitSlop={8}
                accessibilityRole="link"
                accessibilityLabel={t('auth.forgotPassword')}
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text variant="ui/label" style={{ color: colors.accent }}>
                  {t('auth.forgotPassword')}
                </Text>
              </Pressable>
            </View>

            {submitError ? (
              <Text variant="ui/caption" style={{ color: colors.danger }}>
                {submitError}
              </Text>
            ) : null}

            <Button
              variant="accent"
              label={t('auth.signIn')}
              onPress={onSubmit}
              loading={login.isPending}
              disabled={submitDisabled}
              fullWidth
              style={{ marginTop: 4 }}
              accessibilityLabel={t('auth.signIn')}
            />
          </View>

          {/* Anchored footer: back to the branded welcome / invite flow. */}
          <View style={{ flex: 1 }} />
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 4,
              marginTop: 24,
            }}
          >
            <Text variant="body/small" style={{ color: colors.sub }}>
              {t('auth.noAccountShort')}
            </Text>
            <Pressable
              onPress={() => navigation.navigate('Welcome')}
              hitSlop={8}
              accessibilityRole="link"
              accessibilityLabel={t('auth.invitationHint')}
            >
              <Text
                variant="ui/label-strong"
                style={{ color: colors.accent, textDecorationLine: 'underline' }}
              >
                {t('auth.invitationHint')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
