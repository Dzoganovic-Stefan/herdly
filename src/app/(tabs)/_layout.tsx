import { Tabs } from 'expo-router';
import { TabButton } from '../../components/TabButton';
import { TabItem } from '../../components/TabItem';
import { t } from '../../i18n/en';
import { colors, fonts, fontSizes, layout } from '../../theme';

// Bottom tab bar. File names in this folder become the tabs:
// index.tsx = Home, cows/ = Cows, milk.tsx = Milk, settings.tsx = Settings.
// Design: the active tab shows a soft pill around the icon, label below (see TabItem).
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // The icon and label are drawn together by TabItem, so the tab bar's own
        // label is off. TabItem keeps labels at 12 px and never scales them.
        tabBarShowLabel: false,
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
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.home,
          tabBarIcon: ({ focused }) => <TabItem icon="home" label={t.tabs.home} active={focused} />,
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
          tabBarIcon: ({ focused }) => <TabItem icon="cow" label={t.tabs.cows} active={focused} />,
        }}
      />
      <Tabs.Screen
        name="milk"
        options={{
          title: t.tabs.milk,
          tabBarIcon: ({ focused }) => <TabItem icon="milk" label={t.tabs.milk} active={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t.tabs.settings,
          tabBarIcon: ({ focused }) => <TabItem icon="gear" label={t.tabs.settings} active={focused} />,
        }}
      />
    </Tabs>
  );
}
