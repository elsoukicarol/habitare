import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Linking from 'expo-linking';

import { api } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { t } from '@/lib/i18n';
import { linking } from '@/navigation/linking';
import { RootNavigator } from '@/navigation/RootNavigator';
import { ThemeProvider } from '@/theme';

import { useAuthStore } from '../store';

jest.mock('@/api/client', () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@/features/devices/api', () => ({
  registerPushToken: jest.fn().mockResolvedValue(undefined),
  attachPushTokenRefresh: jest.fn(() => () => {}),
}));

// Stand-ins for the role roots — see navigation/__tests__/deepLinks.test.tsx.
jest.mock('@/navigation/TenantTabs', () => {
  const { Text } = jest.requireActual('react-native');
  return { TenantTabs: () => <Text testID="root">TenantRoot</Text> };
});
jest.mock('@/navigation/MaintainerTabs', () => {
  const { Text } = jest.requireActual('react-native');
  return { MaintainerTabs: () => <Text testID="root">MaintainerRoot</Text> };
});
jest.mock('@/navigation/UnauthedStack', () => {
  const { Text } = jest.requireActual('react-native');
  return { UnauthedStack: () => <Text testID="root">Unauthed</Text> };
});

const TOKEN = '18d0c656cada32a4b66b614515643d819c0968b12345a998f37e49f1d72e3aa3';
const NEW_USER = {
  id: 'u2',
  email: 'new@habitare.local',
  name: 'New Tenant',
  role: 'tenant' as const,
  language: 'en' as const,
};

let consoleError: jest.SpyInstance;

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  useAuthStore.setState({ token: null, user: null, linkEndedSession: false });
  queryClient.clear();
  jest.mocked(api.get).mockResolvedValue({
    data: {
      id: 'inv1',
      email: NEW_USER.email,
      role: 'tenant',
      inviter: { id: 'u1', name: 'Sam Rivera' },
      building: { id: 'b1', name: 'Cedar Court' },
    },
  } as never);
  jest.mocked(api.post).mockResolvedValue({
    data: { token: 'new-session-token', user: NEW_USER },
  } as never);
  jest.mocked(Linking.getInitialURL).mockResolvedValue(`habitare://invite/${TOKEN}`);
  jest.mocked(Linking.addEventListener).mockReturnValue({
    remove: jest.fn(),
  } as unknown as ReturnType<typeof Linking.addEventListener>);
});

// Jest gives each test file its own module registry, so this only affects this
// suite. Without it react-query's garbage-collection timers outlive the tests
// and jest never exits — MutationCache.clear() drops mutations without
// cancelling them.
beforeAll(() => {
  queryClient.setDefaultOptions({
    queries: { gcTime: 0, retry: false },
    mutations: { gcTime: 0 },
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  consoleError.mockRestore();
});

/** Every deep link that misses its target shows up as this navigator error. */
function expectNoUnhandledActions() {
  const unhandled = consoleError.mock.calls.filter((args: unknown[]) =>
    args.some((arg) => typeof arg === 'string' && arg.includes('was not handled by any navigator')),
  );
  expect(unhandled).toHaveLength(0);
}

async function openInvitationLink() {
  render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer linking={linking}>
          <RootNavigator />
        </NavigationContainer>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  await act(async () => {});
  await screen.findByText(t('auth.invitationTitle'));
}

async function fillAndSubmit() {
  fireEvent.changeText(screen.getByLabelText(t('auth.fullName')), NEW_USER.name);
  fireEvent.changeText(screen.getByLabelText(t('auth.newPassword')), 'sup3rsecret');
  fireEvent.changeText(screen.getByLabelText(t('auth.confirmPassword')), 'sup3rsecret');
  await act(async () => {
    fireEvent.press(screen.getByText(t('auth.createAccount')));
  });
}

describe('InvitationAccept via deep link', () => {
  it('opens from a link tapped while another account is signed in', async () => {
    useAuthStore.setState({
      token: 'old-session',
      user: { ...NEW_USER, id: 'u9', role: 'maintainer', email: 'maintainer@habitare.local' },
    });

    await openInvitationLink();

    expect(
      screen.getByText(t('auth.invitationToBuilding', { building: 'Cedar Court' })),
    ).toBeTruthy();
    // The previous session is gone, so the flow can't complete as somebody else.
    expect(useAuthStore.getState().token).toBeNull();
    expect(screen.getByText(t('auth.signedOutForInvitation'))).toBeTruthy();
    expectNoUnhandledActions();
  });

  it('hands over to the new account root once the invitation is accepted', async () => {
    await openInvitationLink();
    await fillAndSubmit();

    // Signing the new account in swaps the root screen and drops the route the
    // link came from — the screen has to hand over rather than be unmounted.
    await waitFor(() => expect(screen.getByTestId('root')).toHaveTextContent('TenantRoot'));
    expect(screen.queryByText(t('auth.invitationTitle'))).toBeNull();
    expect(useAuthStore.getState().user).toEqual(NEW_USER);
    // The hand-over dispatches while the root screen is being swapped out.
    expectNoUnhandledActions();
  });
});
