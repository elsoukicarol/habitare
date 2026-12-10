import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { z } from 'zod';

import { flattenPages } from '@/api/envelope';
import { isApiError } from '@/api/errors';
import DateTimePicker from '@/components/DateTimePicker';
import { Banner, Button, DropdownField, Input, PickerSheet, Screen, Text } from '@/components/ui';
import { useBuildingList } from '@/features/buildings/api';
import { CATEGORIES, type Category } from '@/features/requests/types';
import { t } from '@/lib/i18n';
import { radius, useTheme } from '@/theme';

import { useCreateExpense } from '../api';

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

const schema = z.object({
  buildingId: z.string().uuid('expenses.selectBuilding'),
  description: z.string().trim().min(2, 'expenses.descriptionRequired'),
  amount: z
    .string()
    .refine(
      (v) => Number.isFinite(Number(v.replace(',', '.'))) && Number(v.replace(',', '.')) > 0,
      'expenses.amountInvalid',
    ),
  category: z.enum(CATEGORIES),
});
type FormInput = z.infer<typeof schema>;

type Receipt = { uri: string; name: string; type: string; size: number };

export function CreateExpenseScreen() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const create = useCreateExpense();
  const buildings = useBuildingList();
  const [date, setDate] = useState(() => new Date());
  const [pickerOpen, setPickerOpen] = useState(Platform.OS !== 'android'); // inline on iOS and web
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | 'building' | 'category'>(null);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormInput>({
    resolver: zodResolver(schema),
    defaultValues: { buildingId: '', description: '', amount: '', category: 'PLUMBING' },
    mode: 'onBlur',
  });

  const buildingList = flattenPages(buildings.data?.pages);
  const buildingId = watch('buildingId');
  const category = watch('category');
  const selectedBuilding = buildingList.find((b) => b.id === buildingId);

  const pickReceipt = async () => {
    setReceiptError(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    if (asset.size && asset.size > MAX_RECEIPT_BYTES) {
      setReceiptError(t('expenses.receiptTooLarge'));
      return;
    }
    setReceipt({
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType ?? 'application/octet-stream',
      size: asset.size ?? 0,
    });
  };

  const onSubmit = handleSubmit((values) => {
    create.mutate(
      {
        buildingId: values.buildingId,
        description: values.description,
        amount: Number(values.amount.replace(',', '.')),
        category: values.category,
        date: isoDate(date),
        receipt: receipt ?? undefined,
      },
      { onSuccess: () => navigation.goBack() },
    );
  });

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ gap: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
        >
          {create.isError && isApiError(create.error) ? (
            <Banner tone="danger" message={create.error.message} />
          ) : null}

          <View style={{ gap: 6 }}>
            <DropdownField
              label={t('expenses.buildingLabel')}
              value={selectedBuilding?.name ?? ''}
              placeholder={t('expenses.selectBuilding')}
              disabled={buildings.isLoading || create.isPending}
              onPress={() => setSheet('building')}
            />
            {errors.buildingId ? (
              <Text variant="ui/caption" style={{ color: colors.danger }}>
                {t(errors.buildingId.message ?? '')}
              </Text>
            ) : null}
          </View>

          <Controller
            control={control}
            name="description"
            render={({ field, fieldState }) => (
              <Input
                label={t('expenses.descriptionLabel')}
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
            name="amount"
            render={({ field, fieldState }) => (
              <Input
                label={t('expenses.amountLabel')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                keyboardType="decimal-pad"
                editable={!create.isPending}
                error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
              />
            )}
          />

          <DropdownField
            label={t('requests.categoryLabel')}
            value={t(`requests.category.${category}`)}
            disabled={create.isPending}
            onPress={() => setSheet('category')}
          />

          <View style={{ gap: 8 }}>
            <Text variant="eyebrow" style={{ color: colors.sub }}>
              {t('expenses.dateLabel')}
            </Text>
            {Platform.OS === 'android' ? (
              <DropdownField
                value={date.toLocaleDateString()}
                disabled={create.isPending}
                onPress={() => setPickerOpen(true)}
              />
            ) : null}
            {pickerOpen ? (
              <DateTimePicker
                value={date}
                mode="date"
                onChange={(event, selected) => {
                  if (Platform.OS === 'android') setPickerOpen(false);
                  if (event.type === 'set' && selected) setDate(selected);
                }}
                maximumDate={new Date()}
              />
            ) : null}
          </View>

          <View style={{ gap: 8 }}>
            <Text variant="eyebrow" style={{ color: colors.sub }}>
              {t('expenses.receiptOptional')}
            </Text>
            <Pressable
              onPress={pickReceipt}
              accessibilityRole="button"
              accessibilityLabel={t('expenses.attachReceipt')}
              style={{
                borderRadius: radius.input,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.hairline,
                backgroundColor: colors.surfaceAlt,
                paddingVertical: 18,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                minHeight: 56,
              }}
            >
              <Ionicons
                name={receipt ? 'document-attach' : 'add-circle-outline'}
                size={18}
                color={receipt ? colors.accent : colors.sub}
              />
              <Text variant="ui/label" numberOfLines={1}>
                {receipt ? receipt.name : t('expenses.attachReceipt')}
              </Text>
            </Pressable>
            {receiptError ? (
              <Text variant="ui/caption" style={{ color: colors.danger }}>
                {receiptError}
              </Text>
            ) : null}
          </View>

          <Button
            label={t('expenses.submit')}
            onPress={onSubmit}
            loading={create.isPending}
            fullWidth
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={sheet === 'building'}
        title={t('expenses.buildingLabel')}
        options={buildingList.map((b) => ({ value: b.id, label: b.name, sublabel: b.address }))}
        selectedValue={buildingId || undefined}
        onSelect={(value) => {
          setValue('buildingId', value, { shouldValidate: true });
          setSheet(null);
        }}
        onCancel={() => setSheet(null)}
      />

      <PickerSheet<Category>
        visible={sheet === 'category'}
        title={t('requests.categoryLabel')}
        options={CATEGORIES.map((c) => ({ value: c, label: t(`requests.category.${c}`) }))}
        selectedValue={category}
        onSelect={(value) => {
          setValue('category', value, { shouldValidate: true });
          setSheet(null);
        }}
        onCancel={() => setSheet(null)}
      />
    </Screen>
  );
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
