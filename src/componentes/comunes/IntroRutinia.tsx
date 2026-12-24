import { memo, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  RadialGradient,
  Stop,
  LinearGradient as SvgLinearGradient,
} from 'react-native-svg';

import { precargarMetal } from '../efectos/metal-liquido/metal';
import { CorazonRutinia } from './CorazonRutinia';

/** Tiempo mínimo que la intro permanece visible para dejar cargar fuentes,
 *  sesión, CanvasKit y datos iniciales. */
const DURACION_MINIMA_MS = 2200;
const DURACION_SALIDA_MS = 560;
const ANILLO = 148;
const HALO = 332;

const FUENTE_TITULO = Platform.select({
  web: "'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif",
  default: 'Outfit_700Bold',
});
const FUENTE_ETIQUETA = Platform.select({
  web: "'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif",
  default: 'Outfit_500Medium',
});

export interface IntroRutiniaProps {
  /** `true` cuando fuentes, sesión y datos base ya están listos. */
  lista: boolean;
  /** Se llama cuando la cortina de entrada ya se desvaneció del todo. */
  onTerminada: () => void;
}

/**
 * Cortina de bienvenida de Rutinia.
 *
 * Muestra el emblema del corazón con un anillo metálico que gira, un destello
 * que recorre el aro, un latido suave y el logotipo editorial. Se mantiene al
 * menos `DURACION_MINIMA_MS` y sólo se desvanece cuando la app está lista,
 * revelando la interfaz ya cargada debajo.
 */
export const IntroRutinia = memo(function IntroRutinia({
  lista,
  onTerminada,
}: IntroRutiniaProps) {
  const reduceMotion = useReducedMotion();
  const [tiempoMinimo, setTiempoMinimo] = useState(false);
  const debeSalir = lista && tiempoMinimo;

  const entrada = useSharedValue(0);
  const corazonEntrada = useSharedValue(0);
  const latido = useSharedValue(1);
  const giroAnillo = useSharedValue(0);
  const giroBrillo = useSharedValue(0);
  const pulsoHalo = useSharedValue(0.55);
  const texto = useSharedValue(0);
  const linea = useSharedValue(0);
  const salida = useSharedValue(0);

  useEffect(() => {
    const timer = setTimeout(() => setTiempoMinimo(true), DURACION_MINIMA_MS);
    return () => clearTimeout(timer);
  }, []);

  // Retira el splash estático del HTML en cuanto React toma el control y
  // aprovecha la intro para calentar CanvasKit antes de revelar la app.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const ventana = window as unknown as { __rutiniaIntroLista?: () => void };
    ventana.__rutiniaIntroLista?.();
    precargarMetal();
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      entrada.value = 1;
      corazonEntrada.value = 1;
      latido.value = 1;
      pulsoHalo.value = 0.72;
      texto.value = 1;
      linea.value = 1;
      return;
    }

    entrada.value = withTiming(1, {
      duration: 900,
      easing: Easing.out(Easing.cubic),
    });
    corazonEntrada.value = withDelay(
      360,
      withSpring(1, { damping: 12, stiffness: 150, mass: 0.85 })
    );
    latido.value = withDelay(
      1300,
      withRepeat(
        withSequence(
          withTiming(1.12, { duration: 170, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 240, easing: Easing.inOut(Easing.quad) }),
          withTiming(1.07, { duration: 150, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 540, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 900 })
        ),
        -1,
        false
      )
    );
    giroAnillo.value = withRepeat(
      withTiming(1, { duration: 14000, easing: Easing.linear }),
      -1,
      false
    );
    giroBrillo.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.linear }),
      -1,
      false
    );
    pulsoHalo.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.55, { duration: 1700, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
    texto.value = withDelay(
      600,
      withTiming(1, { duration: 720, easing: Easing.out(Easing.cubic) })
    );
    linea.value = withDelay(
      820,
      withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) })
    );

    return () => {
      cancelAnimation(entrada);
      cancelAnimation(corazonEntrada);
      cancelAnimation(latido);
      cancelAnimation(giroAnillo);
      cancelAnimation(giroBrillo);
      cancelAnimation(pulsoHalo);
      cancelAnimation(texto);
      cancelAnimation(linea);
    };
  }, [
    reduceMotion,
    entrada,
    corazonEntrada,
    latido,
    giroAnillo,
    giroBrillo,
    pulsoHalo,
    texto,
    linea,
  ]);

  // La salida sólo comienza cuando se cumplen ambos: tiempo mínimo y app lista.
  useEffect(() => {
    if (!debeSalir) return;
    salida.value = withTiming(1, {
      duration: DURACION_SALIDA_MS,
      easing: Easing.inOut(Easing.cubic),
    });
    const timer = setTimeout(onTerminada, DURACION_SALIDA_MS + 60);
    return () => clearTimeout(timer);
  }, [debeSalir, onTerminada, salida]);

  const estiloRaiz = useAnimatedStyle(() => ({
    opacity: 1 - salida.value,
    transform: [{ scale: interpolate(salida.value, [0, 1], [1, 1.035]) }],
  }));

  const estiloAnillo = useAnimatedStyle(() => ({
    opacity: entrada.value,
    transform: [
      { scale: interpolate(entrada.value, [0, 1], [0.72, 1]) },
      { rotate: `${giroAnillo.value * 360}deg` },
    ],
  }));

  const estiloBrillo = useAnimatedStyle(() => ({
    opacity: entrada.value * 0.9,
    transform: [
      { scale: interpolate(entrada.value, [0, 1], [0.72, 1]) },
      { rotate: `${giroBrillo.value * 360}deg` },
    ],
  }));

  const estiloHalo = useAnimatedStyle(() => ({
    opacity: pulsoHalo.value * entrada.value,
  }));

  const estiloCorazon = useAnimatedStyle(() => ({
    opacity: interpolate(corazonEntrada.value, [0, 1], [0, 1]),
    transform: [{ scale: corazonEntrada.value * latido.value }],
  }));

  const estiloTexto = useAnimatedStyle(() => ({
    opacity: texto.value,
    transform: [{ translateY: interpolate(texto.value, [0, 1], [14, 0]) }],
  }));

  const estiloLinea = useAnimatedStyle(() => ({
    opacity: linea.value,
    transform: [{ scaleX: linea.value }],
  }));

  return (
    <Animated.View
      style={[styles.raiz, estiloRaiz]}
      pointerEvents={debeSalir ? 'none' : 'auto'}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Cargando Rutinia"
    >
      <View pointerEvents="none" style={styles.auraBase} />
      <View pointerEvents="none" style={styles.auraAmbar} />
      <View pointerEvents="none" style={styles.auraCarmesi} />

      <View style={styles.escenario}>
        <View style={styles.anilloContenedor}>
          <Animated.View pointerEvents="none" style={[styles.halo, estiloHalo]}>
            <Svg width={HALO} height={HALO} viewBox="0 0 320 320">
              <Defs>
                <RadialGradient
                  id="rutinia-intro-halo"
                  cx="160"
                  cy="160"
                  r="160"
                  fx="160"
                  fy="160"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor="#F47732" stopOpacity="0.34" />
                  <Stop offset="0.42" stopColor="#C2243D" stopOpacity="0.16" />
                  <Stop offset="1" stopColor="#C2243D" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Circle cx="160" cy="160" r="160" fill="url(#rutinia-intro-halo)" />
            </Svg>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[styles.capaAnillo, estiloAnillo]}>
            <Svg width={ANILLO} height={ANILLO} viewBox="0 0 200 200">
              <Defs>
                <SvgLinearGradient
                  id="rutinia-intro-metal"
                  x1="18"
                  y1="14"
                  x2="182"
                  y2="186"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor="#FFE2C4" />
                  <Stop offset="0.18" stopColor="#FFB577" />
                  <Stop offset="0.36" stopColor="#F47732" />
                  <Stop offset="0.52" stopColor="#8E3011" />
                  <Stop offset="0.68" stopColor="#FFD0A8" />
                  <Stop offset="0.84" stopColor="#B74616" />
                  <Stop offset="1" stopColor="#67210C" />
                </SvgLinearGradient>
              </Defs>
              <Circle
                cx="100"
                cy="100"
                r="90"
                fill="none"
                stroke="url(#rutinia-intro-metal)"
                strokeWidth="13"
              />
            </Svg>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[styles.capaAnillo, estiloBrillo]}>
            <Svg width={ANILLO} height={ANILLO} viewBox="0 0 200 200">
              <Circle
                cx="100"
                cy="100"
                r="90"
                fill="none"
                stroke="#FFF1E3"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray="84 482"
                opacity={0.82}
              />
            </Svg>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[styles.corazonContenedor, estiloCorazon]}>
            <CorazonRutinia size={52} color="#FFFFFF" />
          </Animated.View>
        </View>

        <Animated.View style={[styles.bloqueTexto, estiloTexto]}>
          <Text style={styles.titulo}>RUTINIA</Text>
          <Animated.View style={[styles.lineaContenedor, estiloLinea]}>
            <LinearGradient
              colors={['transparent', '#F47732', '#C2243D', 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.linea}
            />
          </Animated.View>
          <Text style={styles.etiqueta}>DISCIPLINA · PROGRESO</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
});

export default IntroRutinia;

const styles = StyleSheet.create({
  raiz: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    backgroundColor: '#040507',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  auraBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#040507',
  },
  auraAmbar: {
    position: 'absolute',
    top: '22%',
    left: '50%',
    width: 420,
    height: 420,
    marginLeft: -210,
    borderRadius: 210,
    backgroundColor: 'rgba(244, 119, 50, 0.065)',
    ...(Platform.OS === 'web'
      ? {
          filter: 'blur(70px)',
        }
      : {}),
  },
  auraCarmesi: {
    position: 'absolute',
    top: '40%',
    left: '50%',
    width: 460,
    height: 460,
    marginLeft: -230,
    borderRadius: 230,
    backgroundColor: 'rgba(194, 36, 61, 0.05)',
    ...(Platform.OS === 'web'
      ? {
          filter: 'blur(90px)',
        }
      : {}),
  },
  escenario: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 18,
  },
  anilloContenedor: {
    width: ANILLO,
    height: ANILLO,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: HALO,
    height: HALO,
    left: (ANILLO - HALO) / 2,
    top: (ANILLO - HALO) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capaAnillo: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corazonContenedor: {
    width: ANILLO,
    height: ANILLO,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? {
          filter: 'drop-shadow(0 0 14px rgba(255, 150, 90, 0.55))',
        }
      : {
          shadowColor: '#FF965A',
          shadowOpacity: 0.65,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 0 },
        }),
  },
  bloqueTexto: {
    alignItems: 'center',
    marginTop: 34,
  },
  titulo: {
    fontFamily: FUENTE_TITULO,
    fontWeight: '700',
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: 9,
    paddingLeft: 9,
    color: '#F7F3EE',
  },
  lineaContenedor: {
    width: 54,
    height: 2,
    marginTop: 12,
    marginBottom: 11,
    borderRadius: 1,
    overflow: 'hidden',
  },
  linea: {
    width: '100%',
    height: '100%',
  },
  etiqueta: {
    fontFamily: FUENTE_ETIQUETA,
    fontWeight: '500',
    fontSize: 9.5,
    lineHeight: 14,
    letterSpacing: 3.1,
    paddingLeft: 3.1,
    color: 'rgba(244, 243, 248, 0.48)',
  },
});
