import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { fuentes, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import { vibrarBoton } from '../../utilidades/hapticos';

const PESTANAS = [
  { name: 'progreso', label: 'Progreso', icon: 'stats-chart-outline', activo: 'stats-chart' },
  { name: 'index', label: 'Home', icon: 'home-outline', activo: 'home' },
  { name: 'rutinas', label: 'Rutinas', icon: 'barbell-outline', activo: 'barbell' },
] as const;

export default function BarraPestanasSpotlight({ state, navigation }: BottomTabBarProps) {
  const { isLandscape, isCompact, isKeyboardVisible, tabBarContentHeight, tabBarBottomOffset } = useLayout();
  const [ancho, setAncho] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const posicion = useSharedValue(0);
  const inicializada = useRef(false);
  const reducirMovimiento = useReducedMotion();
  const rutas = PESTANAS.map((pestana) => ({
    ...pestana,
    ruta: state.routes.find((ruta: { name: string; key: string }) => ruta.name === pestana.name),
  })).filter((pestana) => pestana.ruta !== undefined);
  const rutaActiva = state.routes[state.index]?.key;
  const indiceActivo = rutas.findIndex((pestana) => pestana.ruta?.key === rutaActiva);
  const anchoPestana = rutas.length ? ancho / rutas.length : 0;

  useEffect(() => {
    if (!anchoPestana || indiceActivo < 0) return;
    const destino = indiceActivo * anchoPestana;
    if (!inicializada.current || reducirMovimiento) {
      posicion.value = destino;
      inicializada.current = true;
    } else {
      posicion.value = withSpring(destino, { stiffness: 220, damping: 22, mass: 0.8 });
    }
  }, [anchoPestana, indiceActivo, posicion, reducirMovimiento]);

  const spotlight = useAnimatedStyle(() => ({
    width: anchoPestana,
    transform: [{ translateX: posicion.value }],
  }));
  const haz = useAnimatedStyle(() => ({
    transform: [{ translateX: posicion.value + (anchoPestana - 44) / 2 }],
  }));
  const medir = (evento: LayoutChangeEvent) => setAncho(evento.nativeEvent.layout.width);

  if (isKeyboardVisible) return null;

  return (
    <View pointerEvents="box-none" style={[styles.exterior, Platform.OS === 'web' && styles.exteriorWeb]}>
      <View
        onLayout={medir}
        style={[styles.barra, { height: tabBarContentHeight + tabBarBottomOffset, paddingBottom: tabBarBottomOffset }]}
      >
        {anchoPestana > 0 && indiceActivo >= 0 && (
          <>
            <Animated.View pointerEvents="none" style={[styles.spotlight, { height: tabBarContentHeight - 4 }, spotlight]}>
              <LinearGradient
                colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.05)', 'transparent']}
                style={styles.spotlightFondo}
              />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.haz, haz]}>
              <LinearGradient
                colors={['transparent', 'rgba(255,255,255,0.85)', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </>
        )}
        <View style={[styles.fila, { height: tabBarContentHeight }]}>
          {rutas.map(({ name, label, icon, activo, ruta }) => {
            if (!ruta) return null;
            const seleccionado = ruta.key === rutaActiva;
            const color = seleccionado ? '#FFFFFF' : hover === name ? '#E8EDF4' : noir.muted;
            const abrir = () => {
              vibrarBoton();
              const evento = navigation.emit({ type: 'tabPress', target: ruta.key, canPreventDefault: true });
              if (!seleccionado && !evento.defaultPrevented) navigation.navigate(ruta.name);
            };
            return (
              <Pressable
                key={ruta.key}
                onPress={abrir}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: ruta.key })}
                onHoverIn={() => setHover(name)}
                onHoverOut={() => setHover(null)}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: seleccionado }}
                style={({ pressed }) => [styles.boton, pressed && styles.pulsado]}
              >
                <Ionicons name={seleccionado ? activo : icon} size={isLandscape || isCompact ? 19 : 21} color={color} />
                <Text style={[styles.etiqueta, {
                  color,
                  fontFamily: seleccionado ? fuentes.extraBold : fuentes.medium,
                }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  exterior: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    backgroundColor: '#0B0D13',
  },
  exteriorWeb: { position: 'fixed' as 'absolute' },
  barra: {
    width: '100%',
    backgroundColor: '#0B0D13',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    overflow: 'hidden',
  },
  spotlight: {
    position: 'absolute',
    top: 2,
    height: 46,
    left: 0,
    alignItems: 'center',
  },
  spotlightFondo: { width: '88%', height: '100%', borderRadius: 22 },
  haz: { position: 'absolute', top: 0, left: 0, width: 44, height: 2 },
  fila: { width: '100%', flexDirection: 'row', zIndex: 1 },
  boton: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 3 },
  pulsado: { opacity: 0.75, transform: [{ scale: 0.96 }] },
  etiqueta: { fontSize: 9.5, letterSpacing: 0.2 },
});
