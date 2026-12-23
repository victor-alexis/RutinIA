import { Tabs } from 'expo-router';
import { View } from 'react-native';
import BarraPestanasSpotlight from '../../componentes/navegacion/BarraPestanasSpotlight';
import PanelEntrenamientoEnVivo from '../../componentes/entrenamiento/PanelEntrenamientoEnVivo';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        initialRouteName="index"
        tabBar={(props) => <BarraPestanasSpotlight {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            elevation: 0,
            borderTopWidth: 0,
            backgroundColor: 'transparent',
          },
        }}
      >
        <Tabs.Screen name="progreso" options={{ title: 'Progreso' }} />
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="rutinas" options={{ title: 'Rutinas' }} />
        <Tabs.Screen name="notas" options={{ title: 'Notas', href: null }} />
        <Tabs.Screen name="calendario" options={{ title: 'Calendario', href: null }} />
      </Tabs>
      <PanelEntrenamientoEnVivo />
    </View>
  );
}
