export interface NotificationPrefsView {
  pushEnabled: boolean;
  urgentOnly: boolean;
  emailEnabled: boolean;
}

export interface TenantContextView {
  unit: {
    id: string;
    unitNumber: string;
    floor: number | null;
  };
  building: {
    id: string;
    name: string;
    address: string;
  };
  tenancyStartedAt: string | null;
  openRequestCount: number;
  pendingSignOffCount: number;
  unreadAnnouncementCount: number;
}

export interface MaintainerContextView {
  assignedBuildings: Array<{
    id: string;
    name: string;
    address: string;
  }>;
  needsAckCount: number;
  inProgressCount: number;
  pendingSignOffCount: number;
}

export interface LandlordContextView {
  ownedBuildingsCount: number;
  totalUnits: number;
}

export interface CurrentUserView {
  id: string;
  name: string;
  email: string;
  role: string;
  language: string;
  notificationPrefs: NotificationPrefsView;
  tenantContext?: TenantContextView;
  maintainerContext?: MaintainerContextView;
  landlordContext?: LandlordContextView;
  createdAt: string;
}

export interface LoginResponseView {
  token: string;
  user: CurrentUserView;
}
