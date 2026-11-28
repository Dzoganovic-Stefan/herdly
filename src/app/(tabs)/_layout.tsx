import { Tabs } from 'expo-router';
import { TabButton } from '../../components/TabButton';
import { TabIcon } from '../../components/TabIcon';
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
          tabBarIcon: ({ color }) => <TabIcon name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="cows"
        options={{
          title: t.tabs.cows,
          tabBarIcon: ({ color }) => <TabIcon name="cow" color={color} />,
        }}
      />
      <Tabs.Screen
        name="milk"
        options={{
          title: t.tabs.milk,
          tabBarIcon: ({ color }) => <TabIcon name="milk" color={color} />,
        }}
      />
    </Tabs>
  );
}
