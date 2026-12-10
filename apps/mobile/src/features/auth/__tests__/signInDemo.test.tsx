import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/theme';

import { SignInScreen } from '../screens/SignInScreen';
import { useAuthStore } from '../store';

let mockDemoEnabled = true;

// A live getter, so each test can flip demo mode. Built with defineProperty
// because Babel's object-spread helper would evaluate a literal getter once.
jest.mock('@/lib/demo', () =>
  Object.defineProperty({ ...jest.requireActual('@/lib/demo') }, 'DEMO_ENABLED', {
    get: () => mockDemoEnabled,
  }),
);
jest.mock('@/api/client', () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@/features/devices/api', () => ({
  registerPushToken: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const USER = {
  id: 'u1',
  email: 'tenant@habitare.example',
  name: 'Demo Tenant',
  role: 'tenant' as const,
  language: 'en' as const,
};

function renderSignIn() {
  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <SignInScreen />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeAll(() => {
  queryClient.setDefaultOptions({
    queries: { gcTime: 0, retry: false },
    mutations: { gcTime: 0 },
  });
});

beforeEach(() => {
  mockDemoEnabled = true;
  useAuthStore.setState({ token: null, user: null });
  queryClient.clear();
  jest.mocked(api.post).mockReset();
  jest.mocked(api.post).mockResolvedValue({ data: { token: 'demo-token', user: USER } } as never);
});

it.each([
  ['tenant', t('demo.asTenant'), 'tenant@habitare.example'],
  ['maintainer', t('demo.asMaintainer'), 'maintainer@habitare.example'],
])('signs in as the demo %s in one tap', async (_role, label, email) => {
  renderSignIn();

  fireEvent.press(screen.getByLabelText(t('demo.signInAs', { role: label })));

  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/auth/login', { email, password: 'habitare-demo' }),
  );
  await waitFor(() => expect(useAuthStore.getState().token).toBe('demo-token'));
});

it('shows the demo credentials as text', () => {
  renderSignIn();

  expect(screen.getByText(t('demo.tryTitle'))).toBeTruthy();
  expect(
    screen.getByText(t('demo.credentialsTenant', { email: 'tenant@habitare.example' })),
  ).toBeTruthy();
  expect(
    screen.getByText(t('demo.credentialsMaintainer', { email: 'maintainer@habitare.example' })),
  ).toBeTruthy();
  expect(
    screen.getByText(t('demo.credentialsPassword', { password: 'habitare-demo' })),
  ).toBeTruthy();
});

it('shows no demo block when demo mode is off', () => {
  mockDemoEnabled = false;
  renderSignIn();

  expect(screen.queryByText(t('demo.tryTitle'))).toBeNull();
  expect(screen.getByLabelText(t('auth.signIn'))).toBeTruthy();
});
