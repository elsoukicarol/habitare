import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/theme';

import { DemoServerGate } from '../DemoServerGate';

function renderGate(props: { enabled: boolean; ping: () => Promise<boolean> }) {
  return render(
    <ThemeProvider>
      <DemoServerGate {...props}>
        <Text>App content</Text>
      </DemoServerGate>
    </ThemeProvider>,
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('renders the app straight away, without polling, outside demo mode', () => {
  const ping = jest.fn<Promise<boolean>, []>();
  renderGate({ enabled: false, ping });

  expect(screen.getByText('App content')).toBeTruthy();
  expect(ping).not.toHaveBeenCalled();
});

it('shows the wake-up screen while the server sleeps, then the app', async () => {
  const ping = jest
    .fn<Promise<boolean>, []>()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(false)
    .mockResolvedValue(true);
  renderGate({ enabled: true, ping });

  await act(() => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.getByText(t('demo.wakingBody'))).toBeTruthy();
  expect(screen.queryByText('App content')).toBeNull();

  await act(() => jest.advanceTimersByTimeAsync(6_000));
  expect(screen.getByText('App content')).toBeTruthy();
  expect(ping).toHaveBeenCalledTimes(3);
});

it('offers a retry after the deadline, which polls again', async () => {
  const ping = jest.fn<Promise<boolean>, []>().mockResolvedValue(false);
  renderGate({ enabled: true, ping });

  await act(() => jest.advanceTimersByTimeAsync(125_000));
  expect(screen.getByText(t('demo.failedTitle'))).toBeTruthy();
  const callsBeforeRetry = ping.mock.calls.length;

  ping.mockResolvedValue(true);
  fireEvent.press(screen.getByLabelText(t('demo.retry')));
  await act(() => jest.advanceTimersByTimeAsync(0));

  expect(ping).toHaveBeenCalledTimes(callsBeforeRetry + 1);
  expect(screen.getByText('App content')).toBeTruthy();
});
