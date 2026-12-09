import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  BarChart3,
  House,
  type LucideProps,
  User,
  Users,
} from 'lucide-react-native';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppIcon } from '../components/ui/AppIcon';
import { DashboardScreen } from '../screens/app/DashboardScreen';
import { GameLobbyScreen } from '../screens/app/GameLobbyScreen';
import { ProfileScreen } from '../screens/app/ProfileScreen';
import { StatisticsScreen } from '../screens/app/StatisticsScreen';
import { useAuthStore } from '../store/authStore';
import { useFriendsStore } from '../store/friendsStore';
import { authSpacing } from '../theme/spacing';
import { FloatingTabBar } from './FloatingTabBar';
import { TabBarScrollProvider } from './tabBarScroll';
import type { AppTabParamList } from './types';

const Tab = createBottomTabNavigator<AppTabParamList>();

type TabIconProps = {
  focused: boolean;
  color: string;
  icon: ComponentType<LucideProps>;
};

function TabIcon({ focused, color, icon: Icon }: TabIconProps) {
  return (
    <View style={styles.iconWrap}>
      <AppIcon
        icon={Icon}
        size="md"
        weight={focused ? 'strong' : 'regular'}
        color={color}
      />
    </View>
  );
}

export function AppTabs() {
  // Unanswered friend requests show as a badge on the profile tab.
  const userId = useAuthStore((state) => state.user?.id);
  const newRequests = useFriendsStore((state) =>
    userId && state.ownerId === userId
      ? (state.state?.incoming.length ?? 0)
      : 0,
  );
  return (
    <TabBarScrollProvider>
      <Tab.Navigator
        initialRouteName="Dashboard"
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          // Pages slide a little and cross-fade when the tab changes.
          animation: 'shift',
        }}
      >
        <Tab.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ focused, color }) => (
              <TabIcon focused={focused} color={color} icon={House} />
            ),
          }}
        />
        <Tab.Screen
          name="Statistics"
          component={StatisticsScreen}
          options={{
            title: 'Statistik',
            tabBarIcon: ({ focused, color }) => (
              <TabIcon focused={focused} color={color} icon={BarChart3} />
            ),
          }}
        />
        <Tab.Screen
          name="GameLobby"
          component={GameLobbyScreen}
          options={{
            title: 'Tische',
            tabBarIcon: ({ focused, color }) => (
              <TabIcon focused={focused} color={color} icon={Users} />
            ),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            title: 'Profil',
            tabBarBadge: newRequests || undefined,
            tabBarIcon: ({ focused, color }) => (
              <TabIcon focused={focused} color={color} icon={User} />
            ),
          }}
        />
      </Tab.Navigator>
    </TabBarScrollProvider>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    borderRadius: authSpacing.sm,
    height: 26,
    justifyContent: 'center',
    width: 28,
  },
});
