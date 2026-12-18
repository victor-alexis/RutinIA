import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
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
  const {
    isLandscape, isKeyboardVisible, leftInset, rightInset,
    tabBarContentHeight, tabBarBottomOffset,
  } = useLayout();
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
      posicion.value = withSpring(destino, { damping: 22, stiffness: 240, mass: 0.7 });
    }
  }, [anchoPestana, indiceActivo, posicion, reducirMovimiento]);

  const indicador = useAnimatedStyle(() => ({
    width: anchoPestana,
    transform: [{ translateX: posicion.value }],
  }));

  const medir = (evento: LayoutChangeEvent) => setAncho(evento.nativeEvent.layout.width);

  if (isKeyboardVisible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.exterior,
        Platform.OS === 'web' && styles.exteriorWeb,
        {
          bottom: tabBarBottomOffset,
          paddingLeft: Math.max(14, leftInset),
          paddingRight: Math.max(14, rightInset),
        },
      ]}
    >
      <View style={[styles.sombra, { height: tabBarContentHeight }]}>
        <LinearGradient
          colors={['#46526A', '#272A3A', '#35384C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.borde}
        >
          <LinearGradient
            colors={['#191D2A', '#10131D', '#151622']}
            style={styles.superficie}
          >
            <View onLayout={medir} style={styles.fila}>
              {anchoPestana > 0 && indiceActivo >= 0 && (
                <Animated.View pointerEvents="none" style={[styles.indicador, indicador]}>
                  <LinearGradient
                    colors={['rgba(92, 200, 255, 0.20)', 'rgba(179, 148, 255, 0.10)']}
                    style={styles.indicadorFondo}
                  >
                    <LinearGradient
                      colors={['transparent', '#8EDCFF', '#B394FF', 'transparent']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.luz}
                    />
                  </LinearGradient>
                </Animated.View>
              )}
              {rutas.map(({ name, label, icon, activo, ruta }) => {
                if (!ruta) return null;
                const seleccionado = ruta.key === rutaActiva;
                const color = seleccionado ? noir.text : hover === name ? noir.ice : noir.muted;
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
                    <Ionicons
                      name={seleccionado ? activo : icon}
                      size={isLandscape ? 19 : 23}
                      color={seleccionado ? noir.info : color}
                    />
                    <Text style={[styles.etiqueta, {
                      color,
                      fontFamily: seleccionado ? fuentes.bold : fuentes.medium,
                      fontSize: isLandscape ? 10 : 11.5,
                    }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </LinearGradient>
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  exterior: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  exteriorWeb: {
    // React Native Web admite position: fixed.
    position: 'fixed' as 'absolute',
  },
  sombra: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 24,
    backgroundColor: '#11141E',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 12,
  },
  borde: { flex: 1, borderRadius: 24, padding: 1 },
  superficie: { flex: 1, borderRadius: 23, padding: 3 },
  fila: { flex: 1, flexDirection: 'row', position: 'relative' },
  indicador: { position: 'absolute', top: 0, bottom: 0, left: 0, paddingHorizontal: 2 },
  indicadorFondo: { flex: 1, borderRadius: 18, overflow: 'hidden' },
  luz: { position: 'absolute', top: 0, alignSelf: 'center', width: 32, height: 2, borderRadius: 2 },
  boton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 18 },
  pulsado: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  etiqueta: { letterSpacing: 0.2 },
});
