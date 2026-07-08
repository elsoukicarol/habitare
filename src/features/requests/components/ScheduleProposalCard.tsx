import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { GlassSurface, Pill, Text } from '@/components/ui';
import { formatDate, timeAgo } from '@/lib/date';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import type { ProposalStatus, ScheduleProposal } from '../types';

const toneByStatus: Record<ProposalStatus, 'neutral' | 'ok' | 'danger' | 'warn'> = {
  PENDING: 'warn',
  ACCEPTED: 'ok',
  DECLINED: 'danger',
  COUNTER_PROPOSED: 'neutral',
};

export function ScheduleProposalCard({
  proposal,
  locale = 'en',
  actions,
}: {
  proposal: ScheduleProposal;
  locale?: 'es' | 'en';
  actions?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <GlassSurface glassStyle="regular" style={{ padding: 16, gap: 12 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Text variant="ui/label" style={{ color: colors.sub }}>
          {t('requests.proposalBy', { name: proposal.createdBy.name })}
        </Text>
        <Pill
          tone={toneByStatus[proposal.status]}
          label={t(`requests.proposalStatus.${proposal.status}`, {
            defaultValue: proposal.status,
          })}
        />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.input,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="calendar-outline" size={20} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="display/card-title">
            {formatDate(proposal.proposedDate, 'PPP', locale)}
          </Text>
          <Text variant="mono/label" style={{ marginTop: 2 }}>
            {formatDate(proposal.proposedDate, 'p', locale)} · {timeAgo(proposal.createdAt, locale)}
          </Text>
        </View>
      </View>

      {proposal.notes ? <Text variant="body/default">{proposal.notes}</Text> : null}

      {actions ? <View style={{ marginTop: 4 }}>{actions}</View> : null}
    </GlassSurface>
  );
}
