import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/theme';

import { CreateMenu, type CreateMenuItem } from '../CreateMenu';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** Ancestors of a rendered label, nearest first. */
function ancestorsOf(label: string) {
  const out = [];
  for (let node = screen.getByText(label).parent; node; node = node.parent) out.push(node);
  return out;
}

/** The row wrapper View — the ancestor that carries the row layout. */
function rowStyle(label: string) {
  return ancestorsOf(label).find(
    (node) => typeof node.props.style === 'object' && node.props.style?.flexDirection === 'row',
  )?.props.style;
}

function renderMenu(items: CreateMenuItem[], onClose = jest.fn()) {
  return render(
    <ThemeProvider>
      <CreateMenu visible onClose={onClose} items={items} />
    </ThemeProvider>,
  );
}

describe('CreateMenu', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const build = () => {
    const presses = { announcement: jest.fn(), expense: jest.fn(), invitation: jest.fn() };
    const items: CreateMenuItem[] = [
      {
        key: 'announcement',
        icon: 'megaphone-outline',
        label: t('create.announcement'),
        onPress: presses.announcement,
      },
      {
        key: 'expense',
        icon: 'receipt-outline',
        label: t('create.expense'),
        onPress: presses.expense,
      },
      {
        key: 'invitation',
        icon: 'mail-outline',
        label: t('create.invitation'),
        onPress: presses.invitation,
      },
    ];
    return { items, presses };
  };

  it('renders a label for every action', () => {
    renderMenu(build().items);

    expect(screen.getByText('New announcement')).toBeTruthy();
    expect(screen.getByText('New expense')).toBeTruthy();
    expect(screen.getByText('New invitation')).toBeTruthy();
  });

  it('lays each row out as a single icon + label + chevron line', () => {
    renderMenu(build().items);

    // The row wrapper's `flexDirection: 'row'` has to reach the tree as a plain
    // object: NativeWind's interop spreads the `style` prop, and spreading a
    // function yields `{}` — which is what stacked the icon above the chevron
    // and collapsed the flex:1 label to zero height.
    expect(rowStyle('New announcement')).toBeDefined();
    expect(ancestorsOf('New announcement').every((n) => typeof n.props.style !== 'function')).toBe(
      true,
    );
  });

  it('dims the row while it is pressed', () => {
    renderMenu(build().items);
    const row = screen.getByLabelText('New announcement');

    const opacity = () => rowStyle('New announcement')?.opacity;
    // Pressable's `pressed` flag is driven by the responder lifecycle, not by
    // the onPressIn prop, so drive the responder events directly.
    const touch = {
      persist: () => {},
      nativeEvent: { touches: [], changedTouches: [], identifier: 1, pageX: 0, pageY: 0 },
    };

    expect(opacity()).toBe(1);
    act(() => {
      fireEvent(row, 'responderGrant', touch);
      jest.advanceTimersByTime(200);
    });
    expect(opacity()).toBeLessThan(1);
    act(() => {
      // Terminate rather than release: this asserts the style, not the tap.
      fireEvent(row, 'responderTerminate', touch);
      jest.advanceTimersByTime(1000);
    });
    expect(opacity()).toBe(1);
  });

  it('closes and fires the action for the row that was tapped', () => {
    const onClose = jest.fn();
    const { items, presses } = build();
    renderMenu(items, onClose);

    fireEvent.press(screen.getByLabelText('New expense'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(presses.expense).toHaveBeenCalledTimes(1);
    expect(presses.announcement).not.toHaveBeenCalled();
    expect(presses.invitation).not.toHaveBeenCalled();
  });
});
