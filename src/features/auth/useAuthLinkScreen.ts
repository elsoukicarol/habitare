import { useNavigation, useNavigationState } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';

import { rootRouteForRole } from '@/navigation/rootRoute';
import type { RootStackParamList } from '@/navigation/types';

import { endSessionForAuthLink } from './session';
import { selectLinkEndedSession, selectRole, useAuthStore } from './store';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Shared plumbing for the two deep-link screens (ResetPassword,
 * InvitationAccept). They sit at the root of the navigator so links reach them
 * in every auth state, which means they have to manage the session themselves:
 *
 * - any live session is ended on mount, so the flow can't complete while the
 *   app is still authenticated as somebody else;
 * - `exit()` hands back to whichever root matches the session we end on.
 */
export function useAuthLinkScreen() {
  const navigation = useNavigation<Nav>();
  const role = useAuthStore(selectRole);
  const signedOutByLink = useAuthStore(selectLinkEndedSession);
  const [leaving, setLeaving] = useState(false);

  // Mount only. linking.ts normally ends the session before this screen is
  // even reached; this is the safety net for a link that arrives some other
  // way. Re-running it on later session changes would sign out the account an
  // accepted invitation just created.
  useEffect(() => {
    endSessionForAuthLink().catch(() => {
      /* best effort — the session is already cleared in memory */
    });
  }, []);

  // Signing in or out swaps the root screen, and React Navigation silently
  // drops the route that went away — which can leave this screen alone in the
  // stack with nothing behind it. That reconciliation happens after our own
  // effects run and overwrites anything we dispatched in the meantime, so the
  // way out is retried whenever the stack actually changes shape rather than
  // fired once and hoped for.
  const routeCount = useNavigationState((state) => state.routes.length);

  useEffect(() => {
    if (!leaving) return;

    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: rootRouteForRole(role) }] });
  }, [leaving, routeCount, navigation, role]);

  const exit = useCallback(() => setLeaving(true), []);

  return { signedOutByLink, exit };
}
