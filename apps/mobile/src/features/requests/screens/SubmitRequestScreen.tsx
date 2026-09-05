import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { z } from 'zod';

import { isApiError } from '@/api/errors';
import { Banner, Button, CategoryBadge, Chip, Input, Screen, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { TenantRequestsStackParamList } from '@/navigation/types';
import { radius, useTheme } from '@/theme';

import { useCreateRequest } from '../api';
import { MAX_PHOTOS, PhotoPickerField, type PickedPhoto } from '../components/PhotoPickerField';
import { CATEGORIES, PRIORITIES, type Category } from '../types';

const submitSchema = z.object({
  title: z.string().trim().min(3, 'requests.titleTooShort').max(140),
  description: z.string().trim().min(10, 'requests.descriptionTooShort').max(2000),
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
});
type SubmitInput = z.infer<typeof submitSchema>;

type Nav = NativeStackNavigationProp<TenantRequestsStackParamList, 'TenantSubmitRequest'>;

export function SubmitRequestScreen() {
  const navigation = useNavigation<Nav>();
  const create = useCreateRequest();

  const { control, handleSubmit, watch, setValue } = useForm<SubmitInput>({
    resolver: zodResolver(submitSchema),
    defaultValues: {
      title: '',
      description: '',
      category: 'PLUMBING',
      priority: 'MEDIUM',
    },
    mode: 'onBlur',
  });

  const [photos, setPhotosState] = useState<PickedPhoto[]>([]);
  const category = watch('category');
  const priority = watch('priority');

  const onSubmit = handleSubmit((values) => {
    create.mutate(
      {
        ...values,
        photos: photos.map((p) => ({ uri: p.uri, name: p.name, type: p.type })),
      },
      {
        onSuccess: (detail) => {
          navigation.replace('TenantRequestDetail', { id: detail.id });
        },
      },
    );
  });

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ gap: 26, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
        >
          {create.isError && isApiError(create.error) ? (
            <Banner tone="danger" message={create.error.message} />
          ) : null}

          <Controller
            control={control}
            name="title"
            render={({ field, fieldState }) => (
              <Input
                label={t('requests.titleLabel')}
                placeholder={t('requests.titlePlaceholder')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                editable={!create.isPending}
                error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
              />
            )}
          />

          <View style={{ gap: 10 }}>
            <Text variant="eyebrow">{t('requests.categoryLabel')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {CATEGORIES.map((c) => (
                <CategoryOption
                  key={c}
                  category={c}
                  label={t(`requests.category.${c}`)}
                  selected={category === c}
                  onPress={() => setValue('category', c, { shouldValidate: true })}
                />
              ))}
            </View>
          </View>

          <Controller
            control={control}
            name="description"
            render={({ field, fieldState }) => (
              <Input
                label={t('requests.description')}
                placeholder={t('requests.descriptionPlaceholder')}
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

          <View style={{ gap: 10 }}>
            <Text variant="eyebrow">{t('requests.priorityLabel')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PRIORITIES.map((p) => (
                <Chip
                  key={p}
                  label={t(`requests.priority.${p}`)}
                  selected={priority === p}
                  onPress={() => setValue('priority', p, { shouldValidate: true })}
                />
              ))}
            </View>
          </View>

          <PhotoPickerField
            label={t('requests.photosLabel')}
            value={photos}
            onChange={setPhotosState}
          />

          <Button
            label={t('requests.submit')}
            variant="accent"
            onPress={onSubmit}
            loading={create.isPending}
            disabled={photos.length > MAX_PHOTOS}
            fullWidth
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function CategoryOption({
  category,
  label,
  selected,
  onPress,
}: {
  category: Category;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={{ width: 72, alignItems: 'center', gap: 6, minHeight: 44 }}
    >
      <View
        style={{
          padding: 3,
          borderRadius: radius.input + 3,
          borderWidth: 2,
          borderColor: selected ? colors.accent : 'transparent',
        }}
      >
        <CategoryBadge category={category} size={48} />
      </View>
      <Text
        variant="ui/caption"
        numberOfLines={1}
        style={{ color: selected ? colors.ink : colors.sub }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
