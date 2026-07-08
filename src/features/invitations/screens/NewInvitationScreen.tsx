import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { z } from 'zod';

import { flattenPages } from '@/api/envelope';
import { isApiError } from '@/api/errors';
import {
  Banner,
  Button,
  DropdownField,
  Input,
  PickerSheet,
  Screen,
  type PickerOption,
} from '@/components/ui';
import { selectRole, useAuthStore } from '@/features/auth/store';
import { useBuildingList, useBuildingUnits } from '@/features/buildings/api';
import { t } from '@/lib/i18n';
import { space } from '@/theme';

import { useCreateInvitation } from '../api';

const schema = z.object({
  email: z.string().trim().email('auth.invalidEmail'),
  role: z.enum(['tenant', 'maintainer']),
  buildingId: z.string().uuid('invitations.selectBuilding'),
  unitId: z.string().uuid().optional(),
});
type FormInput = z.infer<typeof schema>;
type InviteRole = FormInput['role'];
type Sheet = null | 'role' | 'building' | 'unit';

export function NewInvitationScreen() {
  const navigation = useNavigation();
  const create = useCreateInvitation();
  const buildings = useBuildingList();
  const callerRole = useAuthStore(selectRole);

  const [sheet, setSheet] = useState<Sheet>(null);

  const { control, handleSubmit, watch, setValue } = useForm<FormInput>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', role: 'tenant', buildingId: '', unitId: undefined },
    mode: 'onBlur',
  });

  const buildingList = flattenPages(buildings.data?.pages);
  const role = watch('role');
  const buildingId = watch('buildingId');
  const unitId = watch('unitId');
  const unitsQuery = useBuildingUnits(buildingId || undefined);
  const units = unitsQuery.data ?? [];

  const onSubmit = handleSubmit((values) => {
    create.mutate(values, { onSuccess: () => navigation.goBack() });
  });

  // A maintainer may only invite tenants; anyone else may invite tenants or
  // maintainers. Landlord is no longer a role in this app.
  const rolesAllowed: InviteRole[] =
    callerRole === 'maintainer' ? ['tenant'] : ['tenant', 'maintainer'];

  const roleOptions: PickerOption<InviteRole>[] = rolesAllowed.map((r) => ({
    value: r,
    label: capitalize(t(`roles.${r}`, { defaultValue: r })),
  }));
  const buildingOptions: PickerOption<string>[] = buildingList.map((b) => ({
    value: b.id,
    label: b.name,
  }));
  const unitOptions: PickerOption<string>[] = units.map((u) => ({
    value: u.id,
    label: t('buildings.unitNumber', { number: u.label }),
    sublabel: u.tenant?.name,
  }));

  const selectedBuildingName = buildingList.find((b) => b.id === buildingId)?.name ?? '';
  const selectedUnitLabel = (() => {
    const u = units.find((x) => x.id === unitId);
    return u ? t('buildings.unitNumber', { number: u.label }) : '';
  })();

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ gap: space[6], paddingBottom: space[10] }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
        >
          {create.isError && isApiError(create.error) ? (
            <Banner tone="danger" message={create.error.message} />
          ) : null}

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
                editable={!create.isPending}
                error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
              />
            )}
          />

          {rolesAllowed.length > 1 ? (
            <DropdownField
              label={t('invitations.roleLabel')}
              value={capitalize(t(`roles.${role}`, { defaultValue: role }))}
              disabled={create.isPending}
              onPress={() => setSheet('role')}
            />
          ) : null}

          <DropdownField
            label={t('expenses.buildingLabel')}
            value={selectedBuildingName}
            placeholder={t('invitations.selectBuilding')}
            disabled={create.isPending || buildings.isLoading}
            onPress={() => setSheet('building')}
          />

          {role === 'tenant' && buildingId ? (
            <DropdownField
              label={t('invitations.unitLabel')}
              value={selectedUnitLabel}
              placeholder={t('invitations.unitLabel')}
              disabled={create.isPending}
              onPress={() => setSheet('unit')}
            />
          ) : null}

          <View style={{ paddingTop: space[2] }}>
            <Button
              label={t('invitations.send')}
              onPress={onSubmit}
              loading={create.isPending}
              fullWidth
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet<InviteRole>
        visible={sheet === 'role'}
        title={t('invitations.roleLabel')}
        options={roleOptions}
        selectedValue={role}
        onSelect={(value) => {
          setValue('role', value, { shouldValidate: true });
          setSheet(null);
        }}
        onCancel={() => setSheet(null)}
      />

      <PickerSheet<string>
        visible={sheet === 'building'}
        title={t('expenses.buildingLabel')}
        options={buildingOptions}
        selectedValue={buildingId || undefined}
        onSelect={(value) => {
          setValue('buildingId', value, { shouldValidate: true });
          setValue('unitId', undefined);
          setSheet(null);
        }}
        onCancel={() => setSheet(null)}
      />

      <PickerSheet<string>
        visible={sheet === 'unit'}
        title={t('invitations.unitLabel')}
        options={unitOptions}
        selectedValue={unitId}
        onSelect={(value) => {
          setValue('unitId', unitId === value ? undefined : value, { shouldValidate: true });
          setSheet(null);
        }}
        onCancel={() => setSheet(null)}
      />
    </Screen>
  );
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1);
}
