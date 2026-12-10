import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ForgotPasswordScreen } from '@/features/auth/screens/ForgotPasswordScreen';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import { WelcomeScreen } from '@/features/auth/screens/WelcomeScreen';
import { DEMO_ENABLED } from '@/lib/demo';

import type { UnauthedStackParamList } from './types';

const Stack = createNativeStackNavigator<UnauthedStackParamList>();

// ResetPassword and InvitationAccept are deliberately absent: they are
// root-level routes so deep links reach them while a session is live too.
// See RootNavigator.
//
// The public demo opens straight on SignIn, where the one-tap demo accounts
// are; Welcome stays reachable from its footer link.
export function UnauthedStack() {
  return (
    <Stack.Navigator
      initialRouteName={DEMO_ENABLED ? 'SignIn' : 'Welcome'}
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </Stack.Navigator>
  );
}
