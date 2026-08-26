import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { InvitationAcceptScreen } from '@/features/auth/screens/InvitationAcceptScreen';
import { ResetPasswordScreen } from '@/features/auth/screens/ResetPasswordScreen';
import { selectRole, useAuthStore } from '@/features/auth/store';

import { MaintainerTabs } from './MaintainerTabs';
import { TenantTabs } from './TenantTabs';
import type { RootStackParamList } from './types';
import { UnauthedStack } from './UnauthedStack';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const role = useAuthStore(selectRole);

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {/*
        Exactly one role root is mounted at a time, and it stays first so that
        it is the route React Navigation falls back to when the stack empties
        out after a sign-in or sign-out.
      */}
      {role === 'tenant' ? (
        <Stack.Screen name="TenantRoot" component={TenantTabs} />
      ) : role === 'maintainer' ? (
        <Stack.Screen name="MaintainerRoot" component={MaintainerTabs} />
      ) : (
        <Stack.Screen name="Unauthed" component={UnauthedStack} />
      )}

      {/*
        Deep-link targets, mounted in every auth state. They used to live in the
        Unauthed stack, which is unmounted while signed in — so a reset or
        invitation link tapped from an email was dropped with "was not handled
        by any navigator" (KAN: habitare:// links are dead whenever a session
        exists). Both screens end the session on mount, so nothing authenticated
        is reachable through them.
      */}
      <Stack.Group screenOptions={{ animation: 'slide_from_bottom' }}>
        <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
        <Stack.Screen name="InvitationAccept" component={InvitationAcceptScreen} />
      </Stack.Group>
    </Stack.Navigator>
  );
}
