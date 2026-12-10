/**
 * `Alert` for the app. Native builds get React Native's own; alert.web.ts maps
 * it onto the browser's dialogs, because react-native-web's Alert is a no-op
 * and confirm-then-act flows (sign out, revoke, close) would do nothing.
 */
export { Alert } from 'react-native';
