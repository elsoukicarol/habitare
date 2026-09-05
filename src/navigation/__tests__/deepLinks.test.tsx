import { NavigationContainer } from '@react-navigation/native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as Linking from 'expo-linking';

import { queryClient } from '@/api/queryClient';
import { type AuthUser, type Role, useAuthStore } from '@/features/auth/store';

import { linking } from '../linking';
import { RootNavigator } from '../RootNavigator';

// The role roots pull in the whole tab tree (glass effect, charts, every
// feature screen). This suite is about which root-level route a link resolves
// to, so stand-ins are enough.
jest.mock('../TenantTabs', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return { TenantTabs: () => <RNText testID="root">TenantRoot</RNText> };
});
jest.mock('../MaintainerTabs', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return { MaintainerTabs: () => <RNText testID="root">MaintainerRoot</RNText> };
});
jest.mock('../UnauthedStack', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return { UnauthedStack: () => <RNText testID="root">Unauthed</RNText> };
});

// The real screens are replaced by stand-ins that keep the part under test —
// useAuthLinkScreen, which owns the session handling and the way out.
jest.mock('@/features/auth/screens/ResetPasswordScreen', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { useAuthLinkScreen } = jest.requireActual('@/features/auth/useAuthLinkScreen');
  return {
    ResetPasswordScreen: () => {
      const { signedOutByLink, exit } = useAuthLinkScreen();
      return (
        <>
          <RNText testID="screen">ResetPassword</RNText>
          {signedOutByLink ? <RNText testID="signed-out-notice">notice</RNText> : null}
          <RNText testID="exit" onPress={exit}>
            done
          </RNText>
        </>
      );
    },
  };
});
jest.mock('@/features/auth/screens/InvitationAcceptScreen', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { useAuthLinkScreen } = jest.requireActual('@/features/auth/useAuthLinkScreen');
  return {
    InvitationAcceptScreen: () => {
      useAuthLinkScreen();
      return <RNText testID="screen">InvitationAccept</RNText>;
    },
  };
});

const TOKEN = '18d0c656cada32a4b66b614515643d819c0968b12345a998f37e49f1d72e3aa3';
const RESET_URL = `habitare://reset/${TOKEN}`;
const INVITE_URL = `habitare://invite/${TOKEN}`;

function userWithRole(role: Role): AuthUser {
  return { id: 'u1', email: `${role}@habitare.local`, name: 'Test', role, language: 'en' };
}

function signIn(role: Role) {
  useAuthStore.setState({ token: 'session-token', user: userWithRole(role) });
}

let consoleError: jest.SpyInstance;

beforeEach(() => {
  useAuthStore.setState({ token: null, user: null, linkEndedSession: false });
  queryClient.clear();
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  jest.mocked(Linking.addEventListener).mockReturnValue({
    remove: jest.fn(),
  } as unknown as ReturnType<typeof Linking.addEventListener>);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

/** Every unhandled deep link shows up as this console.error from the navigator. */
function unhandledActionErrors() {
  return consoleError.mock.calls.filter((args: unknown[]) =>
    args.some((arg) => typeof arg === 'string' && arg.includes('was not handled by any navigator')),
  );
}

async function renderApp() {
  const utils = render(
    <NavigationContainer linking={linking}>
      <RootNavigator />
    </NavigationContainer>,
  );
  // Linking resolution is async even when getInitialURL returns null.
  await act(async () => {});
  return utils;
}

/** Delivers a URL the way a link tapped while the app is already running does. */
async function openURLWhileRunning(url: string) {
  const listener = jest.mocked(Linking.addEventListener).mock.calls.at(-1)?.[1];
  expect(listener).toBeDefined();
  await act(async () => {
    listener!({ url });
  });
}

describe.each([
  ['signed out', null],
  ['signed in as tenant', 'tenant' as const],
  ['signed in as maintainer', 'maintainer' as const],
])('deep links, %s', (_label, role) => {
  beforeEach(() => {
    if (role) signIn(role);
  });

  it.each([
    ['habitare://reset/:token', RESET_URL, 'ResetPassword'],
    ['habitare://invite/:token', INVITE_URL, 'InvitationAccept'],
  ])('opens %s on a cold start', async (_name, url, expected) => {
    jest.mocked(Linking.getInitialURL).mockResolvedValue(url);

    await renderApp();

    await waitFor(() => expect(screen.getByTestId('screen')).toHaveTextContent(expected));
    expect(unhandledActionErrors()).toHaveLength(0);
  });

  it.each([
    ['habitare://reset/:token', RESET_URL, 'ResetPassword'],
    ['habitare://invite/:token', INVITE_URL, 'InvitationAccept'],
  ])('opens %s while the app is already running', async (_name, url, expected) => {
    await renderApp();
    await openURLWhileRunning(url);

    await waitFor(() => expect(screen.getByTestId('screen')).toHaveTextContent(expected));
    expect(unhandledActionErrors()).toHaveLength(0);
  });
});

describe('sessions and auth deep links', () => {
  it('ends a live session before the reset screen is usable', async () => {
    signIn('maintainer');
    await renderApp();
    await openURLWhileRunning(RESET_URL);

    await waitFor(() => expect(useAuthStore.getState().token).toBeNull());
    expect(useAuthStore.getState().user).toBeNull();
    expect(screen.getByTestId('screen')).toHaveTextContent('ResetPassword');
  });

  it('tells the user why they were signed out', async () => {
    signIn('tenant');
    await renderApp();
    await openURLWhileRunning(RESET_URL);

    await waitFor(() => expect(screen.getByTestId('signed-out-notice')).toBeOnTheScreen());
  });

  it('shows no sign-out notice when nobody was signed in', async () => {
    await renderApp();
    await openURLWhileRunning(RESET_URL);

    await waitFor(() => expect(screen.getByTestId('screen')).toBeOnTheScreen());
    expect(screen.queryByTestId('signed-out-notice')).toBeNull();
  });

  it('drops the signed-in user cached data on the way out', async () => {
    signIn('maintainer');
    queryClient.setQueryData(['buildings'], [{ id: 'b1' }]);
    await renderApp();
    await openURLWhileRunning(RESET_URL);

    await waitFor(() => expect(queryClient.getQueryData(['buildings'])).toBeUndefined());
  });

  it('leaves the app on the signed-out root once the flow is finished', async () => {
    signIn('maintainer');
    await renderApp();
    await openURLWhileRunning(RESET_URL);
    await waitFor(() => expect(useAuthStore.getState().token).toBeNull());

    await act(async () => {
      screen.getByTestId('exit').props.onPress();
    });

    await waitFor(() => expect(screen.getByTestId('root')).toHaveTextContent('Unauthed'));
    expect(screen.queryByTestId('screen')).toBeNull();
    expect(unhandledActionErrors()).toHaveLength(0);
  });

  it('leaves ordinary links alone', async () => {
    signIn('tenant');
    await renderApp();
    await openURLWhileRunning('habitare://sign-in');

    expect(useAuthStore.getState().token).toBe('session-token');
  });
});
