import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useRef, useState } from 'react';

import { AnnouncementDetailScreen } from '@/features/announcements/screens/AnnouncementDetailScreen';
import { CreateAnnouncementScreen } from '@/features/announcements/screens/CreateAnnouncementScreen';
import { MaintainerAnnouncementsScreen } from '@/features/announcements/screens/MaintainerAnnouncementsScreen';
import { BuildingDetailScreen } from '@/features/buildings/screens/BuildingDetailScreen';
import { BuildingsListScreen } from '@/features/buildings/screens/BuildingsListScreen';
import { CreateExpenseScreen } from '@/features/expenses/screens/CreateExpenseScreen';
import { ExpensesListScreen } from '@/features/expenses/screens/ExpensesListScreen';
import { InvitationsScreen } from '@/features/invitations/screens/InvitationsScreen';
import { NewInvitationScreen } from '@/features/invitations/screens/NewInvitationScreen';
import { NotificationsScreen } from '@/features/notifications/screens/NotificationsScreen';
import { NotificationsSettingsScreen } from '@/features/profile/screens/NotificationsSettingsScreen';
import { PersonalDetailsScreen } from '@/features/profile/screens/PersonalDetailsScreen';
import { ProfileScreen } from '@/features/profile/screens/ProfileScreen';
import { MaintainerHomeScreen } from '@/features/requests/screens/MaintainerHomeScreen';
import { MaintainerRequestsScreen } from '@/features/requests/screens/MaintainerRequestsScreen';
import { RequestDetailScreen } from '@/features/requests/screens/RequestDetailScreen';
import { ResolveRequestScreen } from '@/features/requests/screens/ResolveRequestScreen';
import { t } from '@/lib/i18n';

import { AppTabBar } from './AppTabBar';
import { CreateMenu } from './CreateMenu';
import { tabIcon } from './tabIcons';
import { modernTabOptions, useStackOptions } from './tabStyles';
import type {
  MaintainerBuildingsStackParamList,
  MaintainerExpensesStackParamList,
  MaintainerHomeStackParamList,
  MaintainerInvitationsStackParamList,
  MaintainerProfileStackParamList,
  MaintainerRequestsStackParamList,
  MaintainerTabParamList,
} from './types';

const Tab = createBottomTabNavigator<MaintainerTabParamList>();

const Home = createNativeStackNavigator<MaintainerHomeStackParamList>();
const Requests = createNativeStackNavigator<MaintainerRequestsStackParamList>();
const Buildings = createNativeStackNavigator<MaintainerBuildingsStackParamList>();
const Expenses = createNativeStackNavigator<MaintainerExpensesStackParamList>();
const Invitations = createNativeStackNavigator<MaintainerInvitationsStackParamList>();
const Profile = createNativeStackNavigator<MaintainerProfileStackParamList>();

function HomeStack() {
  return (
    <Home.Navigator screenOptions={useStackOptions()}>
      <Home.Screen
        name="MaintainerHomeIndex"
        component={MaintainerHomeScreen}
        options={{ headerShown: false }}
      />
      <Home.Screen
        name="MaintainerRequestDetail"
        component={RequestDetailScreen}
        options={{ title: '' }}
      />
      <Home.Screen
        name="MaintainerResolveRequest"
        component={ResolveRequestScreen}
        options={{ presentation: 'modal', title: '' }}
      />
      <Home.Screen
        name="MaintainerAnnouncementsList"
        component={MaintainerAnnouncementsScreen}
        options={{ title: '' }}
      />
      <Home.Screen
        name="MaintainerAnnouncementDetail"
        component={AnnouncementDetailScreen}
        options={{ title: '' }}
      />
      <Home.Screen
        name="MaintainerCreateAnnouncement"
        component={CreateAnnouncementScreen}
        options={{ presentation: 'modal', headerShown: false }}
      />
      <Home.Screen
        name="MaintainerNotificationsList"
        component={NotificationsScreen}
        options={{ title: '' }}
      />
    </Home.Navigator>
  );
}

function RequestsStack() {
  return (
    <Requests.Navigator screenOptions={useStackOptions()}>
      <Requests.Screen
        name="MaintainerRequestsList"
        component={MaintainerRequestsScreen}
        options={{ headerShown: false }}
      />
      <Requests.Screen
        name="MaintainerRequestDetail"
        component={RequestDetailScreen}
        options={{ title: '' }}
      />
      <Requests.Screen
        name="MaintainerResolveRequest"
        component={ResolveRequestScreen}
        options={{ presentation: 'modal', title: '' }}
      />
    </Requests.Navigator>
  );
}

function BuildingsStack() {
  return (
    <Buildings.Navigator screenOptions={useStackOptions()}>
      <Buildings.Screen
        name="MaintainerBuildingsList"
        component={BuildingsListScreen}
        options={{ headerShown: false }}
      />
      <Buildings.Screen
        name="MaintainerBuildingDetail"
        component={BuildingDetailScreen}
        options={{ title: '' }}
      />
    </Buildings.Navigator>
  );
}

function ExpensesStack() {
  return (
    <Expenses.Navigator screenOptions={useStackOptions()}>
      <Expenses.Screen
        name="MaintainerExpensesList"
        component={ExpensesListScreen}
        options={{ headerShown: false }}
      />
      <Expenses.Screen
        name="MaintainerCreateExpense"
        component={CreateExpenseScreen}
        options={{ presentation: 'modal', title: '' }}
      />
    </Expenses.Navigator>
  );
}

function InvitationsStack() {
  return (
    <Invitations.Navigator screenOptions={useStackOptions()}>
      <Invitations.Screen
        name="MaintainerInvitationsList"
        component={InvitationsScreen}
        options={{ headerShown: false }}
      />
      <Invitations.Screen
        name="MaintainerNewInvitation"
        component={NewInvitationScreen}
        options={{ presentation: 'modal', title: '' }}
      />
    </Invitations.Navigator>
  );
}

function ProfileStack() {
  return (
    <Profile.Navigator screenOptions={useStackOptions()}>
      <Profile.Screen
        name="MaintainerProfileIndex"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <Profile.Screen
        name="ProfilePersonalDetails"
        component={PersonalDetailsScreen}
        options={{ title: '' }}
      />
      <Profile.Screen
        name="ProfileNotifications"
        component={NotificationsSettingsScreen}
        options={{ title: '' }}
      />
      {/* Relocated off the tab bar — reachable from the Profile menu. */}
      <Profile.Screen
        name="MaintainerExpenses"
        component={ExpensesStack}
        options={{ headerShown: false }}
      />
      <Profile.Screen
        name="MaintainerInvitations"
        component={InvitationsStack}
        options={{ headerShown: false }}
      />
    </Profile.Navigator>
  );
}

type TabNavigate = (name: string, params?: object) => void;

export function MaintainerTabs() {
  const [menuOpen, setMenuOpen] = useState(false);
  // Captured from the tab bar so the create menu can navigate across tabs.
  // Typed structurally to sidestep React Navigation's ParamList generics.
  const navRef = useRef<{ navigate: TabNavigate } | null>(null);

  const createItems = [
    {
      key: 'announcement',
      icon: 'megaphone-outline' as const,
      label: t('create.announcement'),
      onPress: () =>
        navRef.current?.navigate('MaintainerHome', { screen: 'MaintainerCreateAnnouncement' }),
    },
    {
      key: 'expense',
      icon: 'receipt-outline' as const,
      label: t('create.expense'),
      onPress: () =>
        navRef.current?.navigate('MaintainerProfile', {
          screen: 'MaintainerExpenses',
          params: { screen: 'MaintainerCreateExpense' },
        }),
    },
    {
      key: 'invitation',
      icon: 'mail-outline' as const,
      label: t('create.invitation'),
      onPress: () =>
        navRef.current?.navigate('MaintainerProfile', {
          screen: 'MaintainerInvitations',
          params: { screen: 'MaintainerNewInvitation' },
        }),
    },
  ];

  return (
    <>
      <Tab.Navigator
        screenOptions={modernTabOptions}
        tabBar={(props) => {
          navRef.current = props.navigation as unknown as { navigate: TabNavigate };
          return (
            <AppTabBar
              {...props}
              centerAction={{
                icon: 'add',
                accessibilityLabel: t('create.title'),
                onPress: () => setMenuOpen(true),
              }}
            />
          );
        }}
      >
        <Tab.Screen
          name="MaintainerHome"
          component={HomeStack}
          options={{
            title: t('nav.home'),
            tabBarIcon: tabIcon('home-outline'),
            popToTopOnBlur: true,
          }}
        />
        <Tab.Screen
          name="MaintainerRequests"
          component={RequestsStack}
          options={{
            title: t('nav.requests'),
            tabBarIcon: tabIcon('construct-outline'),
            popToTopOnBlur: true,
          }}
        />
        <Tab.Screen
          name="MaintainerBuildings"
          component={BuildingsStack}
          options={{
            title: t('nav.buildings'),
            tabBarIcon: tabIcon('business-outline'),
            popToTopOnBlur: true,
          }}
        />
        <Tab.Screen
          name="MaintainerProfile"
          component={ProfileStack}
          options={{ title: t('nav.profile'), tabBarIcon: tabIcon('person-outline') }}
        />
      </Tab.Navigator>

      <CreateMenu visible={menuOpen} onClose={() => setMenuOpen(false)} items={createItems} />
    </>
  );
}
