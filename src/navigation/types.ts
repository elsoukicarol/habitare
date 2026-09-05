import type { NavigatorScreenParams } from '@react-navigation/native';

export type UnauthedStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  ForgotPassword: undefined;
};

export type TenantHomeStackParamList = {
  TenantHomeIndex: undefined;
  TenantNotificationsList: undefined;
  TenantRequestDetail: { id: string };
};

export type TenantRequestsStackParamList = {
  TenantRequestsList: undefined;
  TenantSubmitRequest: undefined;
  TenantRequestDetail: { id: string };
};

export type TenantAnnouncementsStackParamList = {
  TenantAnnouncementsList: undefined;
  TenantAnnouncementDetail: { id: string };
};

export type TenantProfileStackParamList = {
  TenantProfileIndex: undefined;
  ProfilePersonalDetails: undefined;
  ProfileNotifications: undefined;
};

export type TenantTabParamList = {
  TenantHome: NavigatorScreenParams<TenantHomeStackParamList>;
  TenantRequests: NavigatorScreenParams<TenantRequestsStackParamList>;
  TenantAnnouncements: NavigatorScreenParams<TenantAnnouncementsStackParamList>;
  TenantProfile: NavigatorScreenParams<TenantProfileStackParamList>;
};

// ---- Maintainer stacks ----

export type MaintainerHomeStackParamList = {
  MaintainerHomeIndex: undefined;
  MaintainerRequestDetail: { id: string };
  MaintainerResolveRequest: { id: string };
  // Announcements + Notifications are reachable from Home header icons, not
  // as separate bottom tabs — matches the Figma 6-tab layout.
  MaintainerAnnouncementsList: undefined;
  MaintainerAnnouncementDetail: { id: string };
  MaintainerCreateAnnouncement: undefined;
  MaintainerNotificationsList: undefined;
};

export type MaintainerRequestsStackParamList = {
  MaintainerRequestsList: undefined;
  MaintainerRequestDetail: { id: string };
  MaintainerResolveRequest: { id: string };
};

export type MaintainerBuildingsStackParamList = {
  MaintainerBuildingsList: undefined;
  MaintainerBuildingDetail: { id: string };
};

export type MaintainerExpensesStackParamList = {
  MaintainerExpensesList: undefined;
  MaintainerCreateExpense: undefined;
};

export type MaintainerInvitationsStackParamList = {
  MaintainerInvitationsList: undefined;
  MaintainerNewInvitation: undefined;
};

export type MaintainerProfileStackParamList = {
  MaintainerProfileIndex: undefined;
  ProfilePersonalDetails: undefined;
  ProfileNotifications: undefined;
  // Expenses & Invitations moved off the tab bar; reachable from Profile.
  MaintainerExpenses: NavigatorScreenParams<MaintainerExpensesStackParamList>;
  MaintainerInvitations: NavigatorScreenParams<MaintainerInvitationsStackParamList>;
};

export type MaintainerTabParamList = {
  MaintainerHome: NavigatorScreenParams<MaintainerHomeStackParamList>;
  MaintainerRequests: NavigatorScreenParams<MaintainerRequestsStackParamList>;
  MaintainerBuildings: NavigatorScreenParams<MaintainerBuildingsStackParamList>;
  MaintainerProfile: NavigatorScreenParams<MaintainerProfileStackParamList>;
};

export type RootStackParamList = {
  Unauthed: NavigatorScreenParams<UnauthedStackParamList>;
  TenantRoot: NavigatorScreenParams<TenantTabParamList>;
  MaintainerRoot: NavigatorScreenParams<MaintainerTabParamList>;
  // Deep-link entry points. They live at the root rather than inside the
  // Unauthed stack so `habitare://reset/:token` and `habitare://invite/:token`
  // resolve in every auth state — see linking.ts.
  ResetPassword: { token: string };
  InvitationAccept: { token: string };
};

declare global {
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
