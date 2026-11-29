import { Tabs } from 'expo-router';
import { TabButton } from '../../components/TabButton';
import { TabItem } from '../../components/TabItem';
import { resetTabToMain } from '../../lib/tabStacks';
import { useTabBarBottom } from '../../hooks/useTabBarSpace';
import { t, useLanguage } from '../../i18n';
import { colors, fonts, fontSizes, layout } from '../../theme';

// Bottom tab bar. File names in this folder become the tabs:
// index.tsx = Home, cows/ = Cows, milk/ = Milk, settings.tsx = Settings.
// Design: floating rounded bar, icons only; the active tab has a soft pill (see TabItem).
export default function TabsLayout() {
  const bottom = useTabBarBottom();
  useLanguage(); // redraw this screen (and everything in it) when the language changes
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Icons only: there is no visible label. Each tab gets an
        // accessibilityLabel (from t.tabs) so screen readers still say its name.
        tabBarShowLabel: false,
        // A floating, fully rounded bar. It is positioned over the screens, so
        // each screen leaves room for it (useTabBarSpace). The shadow is what
        // makes it read as floating: the card and screen colours are close.
        tabBarStyle: {
          position: 'absolute',
          start: layout.tabBarSideMargin,
          end: layout.tabBarSideMargin,
          bottom,
          height: layout.tabBarHeight,
          borderRadius: layout.tabBarHeight / 2,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.cardBorder,
          paddingTop: 0,
          paddingBottom: 0,
          paddingHorizontal: 8,
          shadowColor: colors.ink,
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
        },
        tabBarButton: (props) => <TabButton {...props} />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.home,
          tabBarAccessibilityLabel: t.tabs.home,
          tabBarIcon: ({ focused }) => <TabItem icon="home" active={focused} />,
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
          tabPress: () => resetTabToMain(navigation, 'cows'),
        })}
        options={{
          title: t.tabs.cows,
          tabBarAccessibilityLabel: t.tabs.cows,
          tabBarIcon: ({ focused }) => <TabItem icon="cow" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="milk"
        listeners={({ navigation }) => ({
          // Same as Cows: tapping Milk always lands on the main screen, never on
          // a payment period that was left open.
          tabPress: () => resetTabToMain(navigation, 'milk'),
        })}
        options={{
          title: t.tabs.milk,
          tabBarAccessibilityLabel: t.tabs.milk,
          tabBarIcon: ({ focused }) => <TabItem icon="milk" active={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t.tabs.settings,
          tabBarAccessibilityLabel: t.tabs.settings,
          tabBarIcon: ({ focused }) => <TabItem icon="gear" active={focused} />,
        }}
      />
    </Tabs>
  );
}
