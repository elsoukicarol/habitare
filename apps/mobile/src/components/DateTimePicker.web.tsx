import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { createElement } from 'react';

import { radius, useTheme } from '@/theme';

type Props = {
  value: Date;
  mode?: 'date' | 'time' | 'datetime';
  onChange?: (event: DateTimePickerEvent, date?: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
};

const pad = (n: number) => String(n).padStart(2, '0');

function toInputValue(d: Date, mode: Props['mode']): string {
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (mode === 'date') return date;
  if (mode === 'time') return time;
  return `${date}T${time}`;
}

/** Parses an `<input>` value as local wall time, like the native pickers. */
function fromInputValue(raw: string, mode: Props['mode'], base: Date): Date | undefined {
  if (!raw) return undefined;
  const [datePart = '', timePart = ''] =
    mode === 'time' ? ['', raw] : mode === 'date' ? [raw, ''] : raw.split('T');
  const next = new Date(base);
  if (datePart) {
    const [y, m, d] = datePart.split('-').map(Number);
    if (!y || !m || !d) return undefined;
    next.setFullYear(y, m - 1, d);
  }
  if (timePart) {
    const [h, min] = timePart.split(':').map(Number);
    if (h === undefined || min === undefined || Number.isNaN(h) || Number.isNaN(min)) {
      return undefined;
    }
    next.setHours(h, min, 0, 0);
  }
  return Number.isNaN(next.getTime()) ? undefined : next;
}

/**
 * Web stand-in for @react-native-community/datetimepicker: a native browser
 * `<input type="date|time|datetime-local">`. Fires `onChange` with the same
 * `('set', date)` shape the call sites already handle.
 */
export default function DateTimePicker({
  value,
  mode = 'date',
  onChange,
  minimumDate,
  maximumDate,
}: Props) {
  const { colors } = useTheme();
  const type = mode === 'datetime' ? 'datetime-local' : mode;

  return createElement('input', {
    type,
    value: toInputValue(value, mode),
    min: minimumDate ? toInputValue(minimumDate, mode) : undefined,
    max: maximumDate ? toInputValue(maximumDate, mode) : undefined,
    onChange: (e: { target: { value: string } }) => {
      const next = fromInputValue(e.target.value, mode, value);
      if (!next) return;
      onChange?.(
        {
          type: 'set',
          nativeEvent: { timestamp: next.getTime(), utcOffset: -next.getTimezoneOffset() },
        },
        next,
      );
    },
    style: {
      minHeight: 48,
      padding: '0 14px',
      borderRadius: radius.lg,
      border: `1px solid ${colors.hairline}`,
      background: colors.surface,
      color: colors.ink,
      fontSize: 16,
      fontFamily: 'inherit',
      colorScheme: 'light dark',
    },
  });
}
