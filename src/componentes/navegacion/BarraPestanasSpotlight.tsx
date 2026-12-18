import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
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
      posicion.value = withTiming(destino, { duration: 180 });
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
          paddingLeft: Math.max(12, leftInset),
          paddingRight: Math.max(12, rightInset),
        },
      ]}
    >
      <View style={[styles.barra, { height: tabBarContentHeight }]}>
        <View onLayout={medir} style={styles.fila}>
          {anchoPestana > 0 && indiceActivo >= 0 && (
            <Animated.View pointerEvents="none" style={[styles.indicador, indicador]}>
              <View style={styles.indicadorFondo} />
            </Animated.View>
          )}
          {rutas.map(({ name, label, icon, activo, ruta }) => {
            if (!ruta) return null;
            const seleccionado = ruta.key === rutaActiva;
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
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: seleccionado }}
                style={({ pressed }) => [styles.boton, pressed && styles.pulsado]}
              >
                <Ionicons
                  name={seleccionado ? activo : icon}
                  size={isLandscape ? 16 : 18}
                  color={seleccionado ? '#9DDFFF' : noir.muted}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.etiqueta,
                    {
                      color: seleccionado ? noir.text : noir.muted,
                      fontFamily: seleccionado ? fuentes.semiBold : fuentes.medium,
                    },
                  ]}
                >
                  {label}
                </Text>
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
    alignItems: 'center',
    zIndex: 100,
  },
  exteriorWeb: { position: 'fixed' as 'absolute' },
  barra: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    backgroundColor: noir.surface,
    padding: 2,
  },
  fila: { flex: 1, flexDirection: 'row', position: 'relative' },
  indicador: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: 2,
  },
  indicadorFondo: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: 'rgba(117, 206, 255, 0.09)',
  },
  boton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 14,
  },
  pulsado: { opacity: 0.7 },
  etiqueta: { fontSize: 11.5, flexShrink: 1 },
});
