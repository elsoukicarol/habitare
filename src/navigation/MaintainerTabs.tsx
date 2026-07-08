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
        options={{ title: t('requests.title') }}
      />
      <Home.Screen
        name="MaintainerResolveRequest"
        component={ResolveRequestScreen}
        options={{ presentation: 'modal', title: t('requests.resolve') }}
      />
      <Home.Screen
        name="MaintainerAnnouncementsList"
        component={MaintainerAnnouncementsScreen}
        options={{ title: t('announcements.title') }}
      />
      <Home.Screen
        name="MaintainerAnnouncementDetail"
        component={AnnouncementDetailScreen}
        options={{ title: t('announcements.title') }}
      />
      <Home.Screen
        name="MaintainerCreateAnnouncement"
        component={CreateAnnouncementScreen}
        options={{ presentation: 'modal', title: t('announcements.new') }}
      />
      <Home.Screen
        name="MaintainerNotificationsList"
        component={NotificationsScreen}
        options={{ title: t('nav.notifications') }}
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
        options={{ title: t('nav.requests') }}
      />
      <Requests.Screen
        name="MaintainerRequestDetail"
        component={RequestDetailScreen}
        options={{ title: t('requests.title') }}
      />
      <Requests.Screen
        name="MaintainerResolveRequest"
        component={ResolveRequestScreen}
        options={{ presentation: 'modal', title: t('requests.resolve') }}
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
        options={{ title: t('nav.buildings') }}
      />
      <Buildings.Screen
        name="MaintainerBuildingDetail"
        component={BuildingDetailScreen}
        options={{ title: t('buildings.title') }}
      />
    </Buildings.Navigator>
  );
}

function ExpensesStack() {
  return (
    <Expenses.Navigator screenOptions={useStackOptions()}>
      {/* Header for the list is provided by the parent ProfileStack screen
          (see MaintainerExpenses) so it carries a back button to Profile. */}
      <Expenses.Screen
        name="MaintainerExpensesList"
        component={ExpensesListScreen}
        options={{ headerShown: false }}
      />
      <Expenses.Screen
        name="MaintainerCreateExpense"
        component={CreateExpenseScreen}
        options={{ presentation: 'modal', title: t('expenses.new') }}
      />
    </Expenses.Navigator>
  );
}

function InvitationsStack() {
  return (
    <Invitations.Navigator screenOptions={useStackOptions()}>
      {/* Header for the list is provided by the parent ProfileStack screen
          (see MaintainerInvitations) so it carries a back button to Profile. */}
      <Invitations.Screen
        name="MaintainerInvitationsList"
        component={InvitationsScreen}
        options={{ headerShown: false }}
      />
      <Invitations.Screen
        name="MaintainerNewInvitation"
        component={NewInvitationScreen}
        options={{ presentation: 'modal', title: t('invitations.new') }}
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
        options={{ title: t('nav.profile') }}
      />
      <Profile.Screen
        name="ProfilePersonalDetails"
        component={PersonalDetailsScreen}
        options={{ title: t('profile.personalDetails') }}
      />
      <Profile.Screen
        name="ProfileNotifications"
        component={NotificationsSettingsScreen}
        options={{ title: t('profile.notifications') }}
      />
      {/* Relocated off the tab bar — reachable from the Profile menu. The parent
          header (title + back to Profile) is shown here; the nested list roots
          keep headerShown:false so there is exactly one nav bar. */}
      <Profile.Screen
        name="MaintainerExpenses"
        component={ExpensesStack}
        options={{ title: t('nav.expenses') }}
      />
      <Profile.Screen
        name="MaintainerInvitations"
        component={InvitationsStack}
        options={{ title: t('nav.invitations') }}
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
