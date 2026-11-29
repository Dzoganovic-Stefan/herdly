import { Stack } from 'expo-router';
import { colors } from '../../../theme';

// The Cows tab is its own small stack: the list (index) and a cow's detail
// ([tag]). The list stays alive underneath the detail, so when you press
// back the search text and the selected filter are still there.
// On a cold start (or a deep link) the list is always the first route, so the
// dynamic [tag] route can never become the bottom of the stack.
export const unstable_settings = { initialRouteName: 'index' };

export default function CowsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
