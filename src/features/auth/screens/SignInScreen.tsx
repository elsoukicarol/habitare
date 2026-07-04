import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import { isApiError } from '@/api/errors';
import { Screen, Text } from '@/components/ui';
import { LockoutBanner } from '@/features/auth/components/LockoutBanner';
import { registerPushToken } from '@/features/devices/api';
import { t } from '@/lib/i18n';
import type { UnauthedStackParamList } from '@/navigation/types';
import { radius, typography, useTheme, type ThemeColors } from '@/theme';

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

  const onSubmit = handleSubmit((values) => {
    setSubmitError(null);
    login.mutate(
      { ...values, rememberMe },
      {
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
  });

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
          {/* Header: accent home tile + title + warm subtitle. */}
          <View style={{ gap: 14, marginBottom: 28 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.md,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="home" size={22} color={colors.surface} />
            </View>
            <Text variant="display/hero" style={{ color: colors.ink }}>
              {t('auth.signIn')}
            </Text>
            <Text variant="body/lead" style={{ color: colors.sub }}>
              {t('auth.signInSubtitleWarm')}
            </Text>
          </View>

          {lockoutUntil ? (
            <View style={{ marginBottom: 20 }}>
              <LockoutBanner lockoutUntil={lockoutUntil} />
            </View>
          ) : null}

          <View style={{ gap: 14 }}>
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <FieldRow
                  colors={colors}
                  icon="mail-outline"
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
                <FieldRow
                  colors={colors}
                  icon="lock-closed-outline"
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

            <Pressable
              onPress={onSubmit}
              disabled={submitDisabled}
              accessibilityRole="button"
              accessibilityLabel={t('auth.signIn')}
              accessibilityState={{ disabled: submitDisabled, busy: login.isPending }}
              // Static style so the accent fill always paints under NativeWind.
              style={{
                marginTop: 6,
                minHeight: 54,
                borderRadius: radius.button,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: submitDisabled ? 0.5 : 1,
              }}
            >
              {login.isPending ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text variant="ui/button" style={{ color: colors.surface }}>
                  {t('auth.signIn')}
                </Text>
              )}
            </Pressable>
          </View>

          {/* Anchored footer: invitation link back to the welcome/invite flow. */}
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

type FieldRowProps = React.ComponentProps<typeof TextInput> & {
  colors: ThemeColors;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  rightAction?: {
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    accessibilityLabel: string;
  };
};

/**
 * A single form field rendered as a rounded surface card with a leading icon —
 * theme-aware via the `colors` passed down from the screen.
 */
function FieldRow({ colors, icon, error, rightAction, ...input }: FieldRowProps) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accent : colors.hairline;

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor,
          borderRadius: radius.input,
          paddingHorizontal: 14,
          minHeight: 54,
        }}
      >
        <Ionicons name={icon} size={18} color={colors.sub} />
        <TextInput
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          placeholderTextColor={colors.faint}
          style={[typography['body/default'], { flex: 1, color: colors.ink, paddingVertical: 14 }]}
        />
        {rightAction ? (
          <Pressable
            onPress={rightAction.onPress}
            accessibilityRole="button"
            accessibilityLabel={rightAction.accessibilityLabel}
            hitSlop={8}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Ionicons name={rightAction.icon} size={18} color={colors.sub} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="ui/caption" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
