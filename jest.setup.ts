jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'test-token' }),
  getDevicePushTokenAsync: jest.fn().mockResolvedValue({ data: 'test-token' }),
  setNotificationHandler: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// expo-font pulls in expo-asset, which isn't installed in this tree. Stubbing
// it lets anything that imports @/theme (which loads the font modules) render
// under jest.
jest.mock(
  'expo-asset',
  () => {
    class Asset {
      uri: string;
      localUri: string;
      downloaded = true;
      constructor(uri: string) {
        this.uri = uri;
        this.localUri = uri;
      }
      downloadAsync = async () => this;
      static fromModule = (mod: unknown) => new Asset(String(mod));
      static loadAsync = async () => [];
    }
    return { Asset };
  },
  { virtual: true },
);

// expo-linking resolves the URI scheme through the expo-constants manifest,
// which isn't available under jest. `habitare` is the scheme from app.json.
jest.mock('expo-linking', () => ({
  createURL: (path: string) => `habitare:///${String(path).replace(/^\/+/, '')}`,
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
