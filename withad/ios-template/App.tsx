import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ComponentType } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Cart, CartButton, Catalog, Home, ItemScreen } from './src/screens/Catalog';
import { Booking, Contact, Habits, Journal, Timer } from './src/screens/Tools';
import { spec } from './src/spec';
import { StoreProvider } from './src/store';
import { C, dark } from './src/theme';
import { Icon, IconName } from './src/ui';

const TABS: Record<string, [string, IconName, ComponentType]> = {
  catalog: [spec.collection, 'grid', Catalog], booking: ['Book', 'calendar', Booking], habits: ['Habits', 'checkmark-circle', Habits],
  journal: ['Journal', 'create', Journal], timer: ['Focus', 'timer', Timer], contact: ['Contact', 'chatbubble', Contact],
};
const Tab = createBottomTabNavigator(), Stack = createNativeStackNavigator();
const shop = spec.modules.includes('catalog');
const theme = { ...DefaultTheme, dark, colors: { ...DefaultTheme.colors, background: C.bg, card: C.bg, text: C.ink, border: C.line, primary: C.ink } };

function Tabs() {
  const list = (shop || spec.modules.includes('booking') ? ['home'] : []).concat(spec.modules);
  return (
    <Tab.Navigator screenOptions={{ headerTitleStyle: { fontSize: 20, fontWeight: '700' }, headerTitleAlign: 'left', headerShadowVisible: false, headerRight: shop ? () => <CartButton /> : undefined, tabBarActiveTintColor: C.ink, tabBarInactiveTintColor: C.mute, tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line } }}>
      {list.map((m) => { const [title, icon, Screen] = m === 'home' ? ([spec.name, 'home', Home] as [string, IconName, ComponentType]) : TABS[m]; return <Tab.Screen key={m} name={m + 'Tab'} component={Screen} options={{ title, tabBarLabel: m === 'home' ? 'Home' : title, tabBarIcon: ({ color, size, focused }) => <Icon name={(focused ? icon : icon + '-outline') as IconName} size={size} color={color} /> }} />; })}
    </Tab.Navigator>
  );
}
export default function App() {
  return (
    <SafeAreaProvider><StoreProvider><StatusBar style={dark ? 'light' : 'dark'} />
      <NavigationContainer theme={theme} documentTitle={{ formatter: () => spec.name }}><Stack.Navigator screenOptions={{ headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false, title: spec.name }} />
        <Stack.Screen name="Item" component={ItemScreen} /><Stack.Screen name="Cart" component={Cart} options={{ presentation: 'modal' }} />
      </Stack.Navigator></NavigationContainer></StoreProvider></SafeAreaProvider>
  );
}
