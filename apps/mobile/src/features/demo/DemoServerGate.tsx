import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button, Screen, Text } from '@/components/ui';
import { DEMO_ENABLED } from '@/lib/demo';
import { env } from '@/lib/env';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { pingHealth, waitForServer, wakeProgress } from './wakeServer';

type Phase = 'waking' | 'ready' | 'failed';

/**
 * Demo mode only: holds the app on a "waking up the server" screen until the
 * API's health check answers, then renders `children` for good. After the
 * deadline it shows an error with a retry. Outside demo mode it renders
 * `children` straight away and never polls.
 */
export function DemoServerGate({
  children,
  enabled = DEMO_ENABLED,
  ping = () => pingHealth(env.apiUrl),
}: {
  children: ReactNode;
  enabled?: boolean;
  ping?: () => Promise<boolean>;
}) {
  const [phase, setPhase] = useState<Phase>(enabled ? 'waking' : 'ready');
  const [run, setRun] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const cancel = { cancelled: false };
    const startedAt = Date.now();
    const tick = setInterval(() => setElapsedMs(Date.now() - startedAt), 1_000);

    void waitForServer({ ping, cancel }).then((result) => {
      clearInterval(tick);
      if (result === 'cancelled') return;
      setPhase(result === 'ready' ? 'ready' : 'failed');
    });

    return () => {
      cancel.cancelled = true;
      clearInterval(tick);
    };
    // `ping` is deliberately not a dependency: an inline default would restart
    // polling on every render. A retry bumps `run` instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, run]);

  if (phase === 'ready') return <>{children}</>;

  const retry = () => {
    setElapsedMs(0);
    setPhase('waking');
    setRun((n) => n + 1);
  };

  // A server that's already awake answers well inside a second; don't flash
  // the wake-up screen at it.
  if (phase === 'waking' && elapsedMs < 1_000) return <BlankScreen />;

  return phase === 'failed' ? (
    <FailedScreen onRetry={retry} />
  ) : (
    <WakingScreen elapsedMs={elapsedMs} />
  );
}

function BlankScreen() {
  const { colors } = useTheme();
  return <Screen background={colors.canvas} />;
}

function WakingScreen({ elapsedMs }: { elapsedMs: number }) {
  const { colors } = useTheme();
  const progress = wakeProgress(elapsedMs);

  return (
    <Screen background={colors.canvas}>
      <View
        style={{ flex: 1, justifyContent: 'center', gap: 16, maxWidth: 420, alignSelf: 'center' }}
        accessibilityLiveRegion="polite"
        testID="demo-waking"
      >
        <ActivityIndicator color={colors.accent} />
        <Text variant="display/section" style={{ color: colors.ink, textAlign: 'center' }}>
          {t('demo.wakingTitle')}
        </Text>
        <Text variant="body/default" style={{ color: colors.ink, textAlign: 'center' }}>
          {t('demo.wakingBody')}
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
          style={{
            height: 6,
            borderRadius: radius.sm,
            backgroundColor: colors.hairline,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: '100%',
              backgroundColor: colors.accent,
            }}
          />
        </View>
        <Text variant="ui/caption" style={{ color: colors.sub, textAlign: 'center' }}>
          {t('demo.wakingElapsed', { seconds: Math.floor(elapsedMs / 1000) })}
        </Text>
        <Text variant="body/small" style={{ color: colors.sub, textAlign: 'center' }}>
          {t('demo.wakingHint')}
        </Text>
      </View>
    </Screen>
  );
}

function FailedScreen({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();

  return (
    <Screen background={colors.canvas}>
      <View
        style={{ flex: 1, justifyContent: 'center', gap: 16, maxWidth: 420, alignSelf: 'center' }}
        accessibilityRole="alert"
        testID="demo-failed"
      >
        <Text variant="display/section" style={{ color: colors.ink, textAlign: 'center' }}>
          {t('demo.failedTitle')}
        </Text>
        <Text variant="body/default" style={{ color: colors.sub, textAlign: 'center' }}>
          {t('demo.failedBody')}
        </Text>
        <Button
          variant="accent"
          label={t('demo.retry')}
          onPress={onRetry}
          accessibilityLabel={t('demo.retry')}
        />
      </View>
    </Screen>
  );
}
