import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AnnouncementDetailScreen } from '@/features/announcements/screens/AnnouncementDetailScreen';
import { AnnouncementsListScreen } from '@/features/announcements/screens/AnnouncementsListScreen';
import { NotificationsScreen } from '@/features/notifications/screens/NotificationsScreen';
import { NotificationsSettingsScreen } from '@/features/profile/screens/NotificationsSettingsScreen';
import { PersonalDetailsScreen } from '@/features/profile/screens/PersonalDetailsScreen';
import { ProfileScreen } from '@/features/profile/screens/ProfileScreen';
import { TenantHomeScreen } from '@/features/requests/screens/HomeScreen';
import { MyRequestsScreen } from '@/features/requests/screens/MyRequestsScreen';
import { RequestDetailScreen } from '@/features/requests/screens/RequestDetailScreen';
import { SubmitRequestScreen } from '@/features/requests/screens/SubmitRequestScreen';
import { t } from '@/lib/i18n';

import { AppTabBar } from './AppTabBar';
import { tabIcon } from './tabIcons';
import { modernTabOptions, useStackOptions } from './tabStyles';
import type {
  TenantAnnouncementsStackParamList,
  TenantHomeStackParamList,
  TenantProfileStackParamList,
  TenantRequestsStackParamList,
  TenantTabParamList,
} from './types';

const Tab = createBottomTabNavigator<TenantTabParamList>();
const HomeStack = createNativeStackNavigator<TenantHomeStackParamList>();
const RequestsStack = createNativeStackNavigator<TenantRequestsStackParamList>();
const AnnouncementsStack = createNativeStackNavigator<TenantAnnouncementsStackParamList>();
const ProfileStack = createNativeStackNavigator<TenantProfileStackParamList>();

function HomeStackScreen() {
  return (
    <HomeStack.Navigator screenOptions={useStackOptions()}>
      <HomeStack.Screen
        name="TenantHomeIndex"
        component={TenantHomeScreen}
        options={{ headerShown: false }}
      />
      <HomeStack.Screen
        name="TenantRequestDetail"
        component={RequestDetailScreen}
        options={{ title: t('requests.title') }}
      />
      <HomeStack.Screen
        name="TenantNotificationsList"
        component={NotificationsScreen}
        options={{ title: t('nav.notifications') }}
      />
    </HomeStack.Navigator>
  );
}

function RequestsStackScreen() {
  return (
    <RequestsStack.Navigator screenOptions={useStackOptions()}>
      <RequestsStack.Screen
        name="TenantRequestsList"
        component={MyRequestsScreen}
        options={{ title: t('nav.requests') }}
      />
      <RequestsStack.Screen
        name="TenantSubmitRequest"
        component={SubmitRequestScreen}
        options={{ presentation: 'modal', title: t('requests.new') }}
      />
      <RequestsStack.Screen
        name="TenantRequestDetail"
        component={RequestDetailScreen}
        options={{ title: t('requests.title') }}
      />
    </RequestsStack.Navigator>
  );
}

function AnnouncementsStackScreen() {
  return (
    <AnnouncementsStack.Navigator screenOptions={useStackOptions()}>
      <AnnouncementsStack.Screen
        name="TenantAnnouncementsList"
        component={AnnouncementsListScreen}
        options={{ title: t('nav.updates') }}
      />
      <AnnouncementsStack.Screen
        name="TenantAnnouncementDetail"
        component={AnnouncementDetailScreen}
        options={{ title: t('announcements.title') }}
      />
    </AnnouncementsStack.Navigator>
  );
}

function ProfileStackScreen() {
  return (
    <ProfileStack.Navigator screenOptions={useStackOptions()}>
      <ProfileStack.Screen
        name="TenantProfileIndex"
        component={ProfileScreen}
        options={{ title: t('nav.profile') }}
      />
      <ProfileStack.Screen
        name="ProfilePersonalDetails"
        component={PersonalDetailsScreen}
        options={{ title: t('profile.personalDetails') }}
      />
      <ProfileStack.Screen
        name="ProfileNotifications"
        component={NotificationsSettingsScreen}
        options={{ title: t('profile.notifications') }}
      />
    </ProfileStack.Navigator>
  );
}

export function TenantTabs() {
  return (
    <Tab.Navigator
      screenOptions={modernTabOptions}
      tabBar={(props) => (
        <AppTabBar
          {...props}
          centerAction={{
            icon: 'add',
            accessibilityLabel: t('requests.new'),
            onPress: () =>
              props.navigation.navigate('TenantRequests', {
                screen: 'TenantSubmitRequest',
              }),
          }}
        />
      )}
    >
      <Tab.Screen
        name="TenantHome"
        component={HomeStackScreen}
        options={{
          title: t('nav.home'),
          tabBarIcon: tabIcon('home-outline'),
          popToTopOnBlur: true,
        }}
      />
      <Tab.Screen
        name="TenantRequests"
        component={RequestsStackScreen}
        // Reset to the list when leaving the tab, so it never resumes on a
        // request detail left behind by the submit flow.
        options={{
          title: t('nav.requests'),
          tabBarIcon: tabIcon('construct-outline'),
          popToTopOnBlur: true,
        }}
      />
      <Tab.Screen
        name="TenantAnnouncements"
        component={AnnouncementsStackScreen}
        options={{
          title: t('nav.updates'),
          tabBarIcon: tabIcon('megaphone-outline'),
          popToTopOnBlur: true,
        }}
      />
      <Tab.Screen
        name="TenantProfile"
        component={ProfileStackScreen}
        options={{ title: t('nav.profile'), tabBarIcon: tabIcon('person-outline') }}
      />
    </Tab.Navigator>
  );
}
