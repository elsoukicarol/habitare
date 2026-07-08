import { View } from 'react-native';

import { Text, type StepperStep } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { statusColors } from '../statusColors';
import type { RequestStatus } from '../types';

const STEPS = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'] as const;

/**
 * Collapse the four-status lifecycle into a three-stop Stepper
 * (Open → In progress → Resolved) with done/now/todo node states — the shape
 * the shared `<Stepper>` expects. Off-happy-path statuses fall back sensibly
 * (Disputed sits on the last stop; Closed marks every stop done).
 */
export function statusSteps(status: RequestStatus): StepperStep[] {
  const current =
    status === 'CLOSED'
      ? 3
      : status === 'RESOLVED' || status === 'DISPUTED'
        ? 2
        : status === 'IN_PROGRESS'
          ? 1
          : 0; // OPEN, ACKNOWLEDGED
  const labels = [
    t('requests.status.OPEN'),
    t('requests.status.IN_PROGRESS'),
    t('requests.status.RESOLVED'),
  ];
  return labels.map((label, i) => ({
    label,
    state: i < current ? 'done' : i === current ? 'now' : 'todo',
  }));
}

function stepIndex(status: RequestStatus): number {
  switch (status) {
    case 'OPEN':
      return 0;
    case 'ACKNOWLEDGED':
      return 1;
    case 'IN_PROGRESS':
      return 2;
    case 'RESOLVED':
    case 'CLOSED':
      return 3;
    default:
      return -1;
  }
}

export type ProgressRailProps = {
  status: RequestStatus;
  /** Hide the step labels for compact contexts (e.g. list cards). */
  showLabels?: boolean;
};

/**
 * Lifecycle rail (Open → Acknowledged → In progress → Resolved): four equal
 * segments filled with the current status color up to the active step, and
 * hairline for the rest. Renders nothing for statuses off the happy path
 * (DISPUTED) — those keep their status pill instead.
 */
export function ProgressRail({ status, showLabels = true }: ProgressRailProps) {
  const { colors, status: palette } = useTheme();
  const current = stepIndex(status);
  if (current < 0) return null;

  const fill = statusColors(status, palette, colors).solid;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {STEPS.map((step, i) => (
          <View
            key={step}
            style={{
              flex: 1,
              height: 5,
              borderRadius: radius.pill,
              backgroundColor: i <= current ? fill : colors.hairline,
            }}
          />
        ))}
      </View>
      {showLabels ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {STEPS.map((step, i) => (
            <Text
              key={step}
              variant="ui/tiny"
              style={{
                color: i === current ? colors.ink : colors.faint,
                fontWeight: i === current ? '600' : '400',
              }}
            >
              {t(`requests.status.${step}`)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
