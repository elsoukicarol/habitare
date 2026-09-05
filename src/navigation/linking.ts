import type { LinkingOptions } from '@react-navigation/native';
import * as Linking from 'expo-linking';

import { prepareSessionForLink } from './authLinks';
import type { RootStackParamList } from './types';

const prefixes = [Linking.createURL('/'), 'habitare://', 'https://habitare.app'];

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes,
  config: {
    // Puts the Unauthed stack under a deep-linked screen when the link starts
    // the app cold, so ResetPassword / InvitationAccept have somewhere to
    // dismiss to. It is filtered out silently if a role root is mounted.
    initialRouteName: 'Unauthed',
    screens: {
      // Declared at the root — not under Unauthed — because RootNavigator only
      // ever mounts one of Unauthed | TenantRoot | MaintainerRoot. Nested here
      // they had no target whenever a session existed and the link was dropped
      // with "was not handled by any navigator".
      ResetPassword: 'reset/:token',
      InvitationAccept: 'invite/:token',
      Unauthed: {
        screens: {
          SignIn: 'sign-in',
          ForgotPassword: 'forgot-password',
        },
      },
    },
  },

  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (url) await prepareSessionForLink(url, prefixes);
    return url;
  },

  subscribe(listener) {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      void prepareSessionForLink(url, prefixes).then(() => listener(url));
    });
    return () => subscription.remove();
  },
};
