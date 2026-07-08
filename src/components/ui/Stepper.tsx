import { Ionicons } from '@expo/vector-icons';
import { Fragment } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

import { Text } from './Text';

export type StepState = 'done' | 'now' | 'todo';
export type StepperStep = { label: string; state: StepState };
export type StepperProps = { steps: StepperStep[] };

/**
 * Horizontal lifecycle stepper: completed (check) → active → upcoming, with a
 * label under each node. Used for the request lifecycle
 * (Reported → In progress → Resolved).
 */
export function Stepper({ steps }: StepperProps) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {steps.map((step, i) => (
          <Fragment key={step.label}>
            {i > 0 ? (
              <View
                style={{
                  flex: 1,
                  height: 3,
                  borderRadius: 2,
                  marginHorizontal: 3,
                  backgroundColor: steps[i - 1]?.state === 'done' ? colors.ok : colors.hairline,
                }}
              />
            ) : null}
            <StepNode state={step.state} />
          </Fragment>
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>
        {steps.map((step, i) => (
          <Text
            key={step.label}
            variant="ui/tiny"
            style={{
              flex: 1,
              textAlign: i === 0 ? 'left' : i === steps.length - 1 ? 'right' : 'center',
            }}
          >
            {step.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function StepNode({ state }: { state: StepState }) {
  const { colors } = useTheme();
  const base = { width: 20, height: 20, borderRadius: 999 } as const;
  if (state === 'done') {
    return (
      <View
        style={{
          ...base,
          backgroundColor: colors.ok,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="checkmark" size={12} color="#FFFFFF" />
      </View>
    );
  }
  if (state === 'now') {
    return <View style={{ ...base, backgroundColor: colors.warn }} />;
  }
  return <View style={{ ...base, borderWidth: 2, borderColor: colors.faint }} />;
}
