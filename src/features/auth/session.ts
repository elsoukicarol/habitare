import { queryClient } from '@/api/queryClient';

import { useAuthStore } from './store';

/**
 * Ends the current session because a password-reset or invitation deep link
 * arrived.
 *
 * Both links target one specific account: a reset invalidates that account's
 * credentials, and accepting an invitation creates a brand new one. Carrying
 * somebody else's session into either flow would leave the app showing one
 * user's data while acting on another's account, so we drop the session — and
 * their cached queries with it — before the screen opens.
 *
 * No-ops when nobody is signed in, so the signed-out path keeps its normal
 * `linkEndedSession: false` state and the screen shows no sign-out notice.
 */
export async function endSessionForAuthLink(): Promise<void> {
  const { token, user, signOut } = useAuthStore.getState();
  if (token === null && user === null) return;

  await signOut({ endedByLink: true });
  queryClient.clear();
}
