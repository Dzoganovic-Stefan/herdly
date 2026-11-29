import { Stack } from 'expo-router';
import { colors } from '../../../theme';

// The Milk tab is its own small stack, like Cows: the main screen (index) and
// a payment period's detail ([period]). Tapping the Milk tab always resets it
// to the main screen (see the tabPress listener in ../_layout.tsx).
export const unstable_settings = { initialRouteName: 'index' };

export default function MilkLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
