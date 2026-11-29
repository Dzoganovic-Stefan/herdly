import { Tabs } from 'expo-router';
import { TabButton } from '../../components/TabButton';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n/en';
import { colors, fonts, fontSizes, layout } from '../../theme';

// Bottom tab bar. File names in this folder become the tabs:
// index.tsx = Home, cows.tsx = Cows, milk.tsx = Milk.
// Design: the active tab is a rounded primary block with white icon and text.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.white,
        tabBarInactiveTintColor: colors.muted,
        tabBarShowLabel: true,
        tabBarStyle: {
          height: layout.tabBarHeight,
          backgroundColor: colors.card,
          borderTopColor: colors.cardBorder,
          borderTopWidth: 1,
          paddingTop: 8,
          paddingBottom: 8,
          paddingHorizontal: 8,
        },
        tabBarButton: (props) => <TabButton {...props} />,
        tabBarLabelStyle: {
          fontFamily: fonts.bodyBold,
          fontSize: fontSizes.label,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.home,
          tabBarIcon: ({ color }) => <Icon name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="cows"
        listeners={({ navigation }) => ({
          // Tapping Cows must always land on the list, never on a cow that was
          // left open earlier. If the Cows stack has a cow on top, pop back to
          // the list. Tapping the tab while already on it is handled by the
          // stack itself. The back button inside a cow is untouched, so the
          // search text and the selected filter survive that trip.
          tabPress: () => {
            const stack = navigation.getState().routes.find((r: { name: string; state?: { key?: string; index?: number } }) => r.name === 'cows')?.state;
            if (stack?.key && (stack.index ?? 0) > 0) {
              navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key });
            }
          },
        })}
        options={{
          title: t.tabs.cows,
          tabBarIcon: ({ color }) => <Icon name="cow" color={color} />,
        }}
      />
      <Tabs.Screen
        name="milk"
        options={{
          title: t.tabs.milk,
          tabBarIcon: ({ color }) => <Icon name="milk" color={color} />,
        }}
      />
    </Tabs>
  );
}
