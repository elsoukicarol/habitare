import type { AlertButton } from 'react-native';

/**
 * Browser version of React Native's `Alert.alert`, built on window.alert and
 * window.confirm. Those offer at most OK / Cancel, so:
 *   - no buttons, or only one     → window.alert, then that button's onPress
 *   - one action plus a cancel    → window.confirm
 *   - several actions             → one confirm per action, in order, until
 *                                   one is accepted (good enough for a demo)
 */
function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  const text = message ? `${title}\n\n${message}` : title;
  const all = buttons ?? [];
  const cancel = all.find((b) => b.style === 'cancel');
  const actions = all.filter((b) => b !== cancel);

  if (actions.length === 0) {
    window.alert(text);
    cancel?.onPress?.();
    return;
  }
  if (actions.length === 1 && !cancel) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }
  if (actions.length === 1) {
    const action = actions[0];
    if (window.confirm(`${text}\n\n${action?.text ?? 'OK'}?`)) action?.onPress?.();
    else cancel?.onPress?.();
    return;
  }
  for (const action of actions) {
    if (window.confirm(`${text}\n\n${action.text ?? 'OK'}?`)) {
      action.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}

export const Alert = { alert };
