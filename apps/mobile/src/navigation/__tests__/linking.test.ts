import { getStateFromPath } from '@react-navigation/native';

import { extractLinkPath, isAuthDeepLink } from '../authLinks';
import { linking } from '../linking';

const PREFIXES = ['habitare://', 'https://habitare.app', 'exp://192.168.0.2:8081/--/'];
const TOKEN = '18d0c656cada32a4b66b614515643d819c0968b12345a998f37e49f1d72e3aa3';

describe('linking config', () => {
  // The bug: these two were declared under `Unauthed`, which RootNavigator
  // unmounts as soon as a session exists, so the link had no target.
  it.each([
    ['reset', 'ResetPassword'],
    ['invite', 'InvitationAccept'],
  ])('resolves %s/:token to a root-level %s route', (segment, routeName) => {
    const state = getStateFromPath(`${segment}/${TOKEN}`, linking.config);

    const target = state?.routes.at(-1);
    expect(target?.name).toBe(routeName);
    expect(target?.params).toEqual({ token: TOKEN });
    // No nesting: the route is a direct child of the root navigator.
    expect(target?.state).toBeUndefined();
  });

  it('puts the Unauthed stack underneath so the screen can be dismissed', () => {
    const state = getStateFromPath(`reset/${TOKEN}`, linking.config);

    expect(state?.routes.map((r) => r.name)).toEqual(['Unauthed', 'ResetPassword']);
  });

  it('still resolves the signed-out screens', () => {
    expect(getStateFromPath('sign-in', linking.config)?.routes.at(-1)?.name).toBe('Unauthed');
  });
});

describe('extractLinkPath', () => {
  it.each([
    [`habitare://reset/${TOKEN}`, `reset/${TOKEN}`],
    [`https://habitare.app/invite/${TOKEN}`, `invite/${TOKEN}`],
    [`exp://192.168.0.2:8081/--/reset/${TOKEN}`, `reset/${TOKEN}`],
  ])('strips the app prefix from %s', (url, expected) => {
    expect(extractLinkPath(url, PREFIXES)).toBe(expected);
  });

  it('returns null for a URL that is not ours', () => {
    expect(extractLinkPath('https://example.com/reset/abc', PREFIXES)).toBeNull();
  });
});

describe('isAuthDeepLink', () => {
  it.each([
    `habitare://reset/${TOKEN}`,
    `habitare://invite/${TOKEN}`,
    `https://habitare.app/reset/${TOKEN}`,
    `exp://192.168.0.2:8081/--/invite/${TOKEN}`,
  ])('matches %s', (url) => {
    expect(isAuthDeepLink(url, PREFIXES)).toBe(true);
  });

  it.each([
    'habitare://sign-in',
    'habitare://reset', // no token
    'habitare://reset/', // empty token
    'https://example.com/reset/abc', // not one of our prefixes
  ])('does not match %s', (url) => {
    expect(isAuthDeepLink(url, PREFIXES)).toBe(false);
  });
});
