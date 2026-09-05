import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { z } from 'zod';

import { flattenPages } from '@/api/envelope';
import { isApiError } from '@/api/errors';
import {
  AccentItalic,
  Banner,
  Button,
  DropdownField,
  Input,
  PickerSheet,
  Screen,
  Text,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { useBuildingList, useBuildingUnits } from '@/features/buildings/api';
import { formatDate } from '@/lib/date';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { useCreateAnnouncement } from '../api';
import { ANNOUNCEMENT_TYPES, type AnnouncementType } from '../types';

const schema = z.object({
  buildingId: z.string().uuid('announcements.selectBuilding'),
  title: z.string().trim().min(3, 'announcements.titleTooShort'),
  message: z.string().trim().min(10, 'announcements.messageTooShort'),
  type: z.enum(ANNOUNCEMENT_TYPES),
});
type FormInput = z.infer<typeof schema>;

type Audience = 'all' | 'units';

export function CreateAnnouncementScreen() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const create = useCreateAnnouncement();
  const buildings = useBuildingList();
  const locale = useAuthStore((s) => s.user?.language) ?? 'en';

  const [audience, setAudience] = useState<Audience>('all');
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [buildingSheetOpen, setBuildingSheetOpen] = useState(false);
  const [typeSheetOpen, setTypeSheetOpen] = useState(false);
  const [scheduledDate, setScheduledDate] = useState<Date | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const { control, handleSubmit, watch, setValue } = useForm<FormInput>({
    resolver: zodResolver(schema),
    defaultValues: { buildingId: '', title: '', message: '', type: 'GENERAL' },
    mode: 'onBlur',
  });

  const buildingList = useMemo(() => flattenPages(buildings.data?.pages), [buildings.data]);
  const buildingId = watch('buildingId');
  const currentType = watch('type');
  const unitsQuery = useBuildingUnits(buildingId || undefined);
  const selectedBuilding = buildingList.find((b) => b.id === buildingId);
  const unitCount = unitsQuery.data?.length ?? selectedBuilding?.unitCount ?? 0;

  const buildingOptions = useMemo(
    () =>
      buildingList.map((b) => ({
        value: b.id,
        label: b.name,
        sublabel: b.address,
      })),
    [buildingList],
  );

  const typeOptions = useMemo(
    () =>
      ANNOUNCEMENT_TYPES.map((ty) => ({
        value: ty,
        label: t(`announcements.type.${ty}`, { defaultValue: ty }),
      })),
    [],
  );

  const toggleUnit = (id: string) =>
    setSelectedUnits((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const onSubmit = handleSubmit((values) => {
    create.mutate(
      {
        ...values,
        scheduledDate: scheduledDate ? scheduledDate.toISOString() : undefined,
        unitIds: audience === 'units' ? selectedUnits : undefined,
      },
      { onSuccess: () => navigation.goBack() },
    );
  });

  return (
    <Screen edges={['bottom']} padding={0}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
        >
          <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, gap: 8 }}>
            <Text variant="display/section">
              {t('announcements.heroPrefix')}
              <AccentItalic>{t('announcements.heroItalic')}</AccentItalic>
            </Text>
            <Text variant="body/small">{t('announcements.heroSubtitle')}</Text>
          </View>

          <View style={{ paddingHorizontal: 20, paddingVertical: 16, gap: 18 }}>
            {create.isError && isApiError(create.error) ? (
              <Banner tone="danger" message={create.error.message} />
            ) : null}

            <DropdownField
              label={t('announcements.buildingLabel')}
              value={selectedBuilding?.name ?? ''}
              placeholder={
                buildings.isLoading ? t('common.loading') : t('announcements.selectBuilding')
              }
              onPress={() => setBuildingSheetOpen(true)}
              disabled={buildings.isLoading || buildingList.length === 0}
            />

            <Controller
              control={control}
              name="title"
              render={({ field, fieldState }) => (
                <Input
                  label={t('announcements.titleLabel')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  editable={!create.isPending}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                />
              )}
            />

            <Controller
              control={control}
              name="message"
              render={({ field, fieldState }) => (
                <Input
                  label={t('announcements.messageLabel')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  multiline
                  numberOfLines={4}
                  style={{ minHeight: 110, textAlignVertical: 'top' }}
                  editable={!create.isPending}
                  error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                />
              )}
            />

            <DropdownField
              label={t('announcements.typeLabel')}
              value={t(`announcements.type.${currentType}`, { defaultValue: currentType })}
              onPress={() => setTypeSheetOpen(true)}
            />

            <View style={{ gap: 6 }}>
              <DropdownField
                label={t('announcements.scheduledFor')}
                value={scheduledDate ? formatDate(scheduledDate, 'EEE, MMM d · HH:mm', locale) : ''}
                placeholder={t('announcements.scheduledPlaceholder')}
                onPress={() => setDatePickerOpen(true)}
              />
              {datePickerOpen ? (
                <DateTimePicker
                  value={scheduledDate ?? new Date()}
                  mode="datetime"
                  onChange={(event, selected) => {
                    if (Platform.OS === 'android') setDatePickerOpen(false);
                    if (event.type === 'set' && selected) {
                      setScheduledDate(selected);
                    }
                    if (event.type === 'dismissed') setDatePickerOpen(false);
                  }}
                  minimumDate={new Date()}
                />
              ) : null}
              {scheduledDate ? (
                <Pressable
                  onPress={() => setScheduledDate(null)}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.clear')}
                  hitSlop={6}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <Text variant="ui/caption" style={{ color: colors.accent }}>
                    {t('common.clear')}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={{ gap: 6 }}>
              <Text variant="eyebrow" style={{ color: colors.sub }}>
                {t('announcements.audienceLabel')}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 2,
                  padding: 4,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.hairline,
                  backgroundColor: colors.surfaceAlt,
                }}
              >
                <SegmentOption
                  label={t('announcements.audienceAllWithCount', { count: pad(unitCount) })}
                  selected={audience === 'all'}
                  onPress={() => setAudience('all')}
                />
                <SegmentOption
                  label={t('announcements.audienceSpecificUnits')}
                  selected={audience === 'units'}
                  onPress={() => setAudience('units')}
                />
              </View>
            </View>

            {audience === 'units' && buildingId ? (
              <View style={{ gap: 8 }}>
                {(unitsQuery.data ?? []).map((u) => (
                  <Pressable
                    key={u.id}
                    onPress={() => toggleUnit(u.id)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t('buildings.unitNumber', { number: u.label })}
                    accessibilityState={{ checked: selectedUnits.includes(u.id) }}
                    style={{
                      minHeight: 46,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: selectedUnits.includes(u.id) ? colors.accent : colors.hairline,
                      backgroundColor: selectedUnits.includes(u.id)
                        ? colors.accentSoft
                        : colors.surfaceAlt,
                    }}
                  >
                    <Text variant="ui/label-strong">
                      {t('buildings.unitNumber', { number: u.label })}
                    </Text>
                    {u.tenant ? <Text variant="body/small">{u.tenant.name}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Button
              label={t('announcements.send')}
              variant="accent"
              size="lg"
              fullWidth
              loading={create.isPending}
              disabled={audience === 'units' && selectedUnits.length === 0}
              rightIcon={<Ionicons name="checkmark" size={16} color={colors.surface} />}
              onPress={onSubmit}
              style={{ marginTop: 8 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={buildingSheetOpen}
        title={t('announcements.buildingLabel')}
        options={buildingOptions}
        selectedValue={buildingId || undefined}
        onSelect={(v) => {
          setValue('buildingId', v, { shouldValidate: true });
          setSelectedUnits([]);
          setBuildingSheetOpen(false);
        }}
        onCancel={() => setBuildingSheetOpen(false)}
      />

      <PickerSheet<AnnouncementType>
        visible={typeSheetOpen}
        title={t('announcements.typeLabel')}
        options={typeOptions}
        selectedValue={currentType}
        onSelect={(v) => {
          setValue('type', v, { shouldValidate: true });
          setTypeSheetOpen(false);
        }}
        onCancel={() => setTypeSheetOpen(false)}
      />
    </Screen>
  );
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

function SegmentOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={{ flex: 1 }}
    >
      {({ pressed }) => (
        // Fill/padding on an inner View — NativeWind's interop drops a
        // style-as-function on a Pressable. See components/ui/Button.tsx.
        <View
          style={{
            paddingVertical: 10,
            borderRadius: 7,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? colors.accent : 'transparent',
            opacity: pressed ? 0.85 : 1,
          }}
        >
          <Text
            variant="ui/pill"
            style={{
              color: selected ? colors.surface : colors.sub,
              fontSize: 10,
              letterSpacing: 0.2,
            }}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
