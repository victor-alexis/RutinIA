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
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Metal, precargarMetal } from '../efectos/metal-liquido/metal';
import { CorazonRutinia } from './CorazonRutinia';
import { REACTICX_METAL_COLORS } from './RutiniaLogo';

/** Tiempo mínimo que la intro permanece visible para dejar cargar fuentes,
 *  sesión, CanvasKit y datos iniciales. */
const DURACION_MINIMA_MS = 2200;
const DURACION_SALIDA_MS = 620;
const EMBLEMA = 164;
const RADIO_EMBLEMA = EMBLEMA / 2;
const GROSOR_ANILLO = Math.max(1, EMBLEMA * 0.08);
const TAMANO_CORAZON = EMBLEMA * 0.34;
const HALO = 360;

const CURVA_SUAVE = Easing.bezier(0.22, 1, 0.36, 1);

const FUENTE_TITULO = Platform.select({
  web: "'Cinzel Decorative', Georgia, 'Times New Roman', serif",
  default: 'CinzelDecorative_700Bold',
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
 * El emblema central es el componente `Metal` original de Reacticx
 * (https://reacticx.com/components/metal): conserva su shader Skia, su paleta
 * de metal fundido, su brillo orbital y su animación continua. La intro sólo
 * lo acompaña con la entrada del emblema, el latido del corazón vectorial, un
 * halo cálido y el logotipo editorial. Se mantiene al menos
 * `DURACION_MINIMA_MS` y sólo se desvanece cuando la app está lista.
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
  const pulsoHalo = useSharedValue(0.55);
  const texto = useSharedValue(0);
  const linea = useSharedValue(0);
  const salida = useSharedValue(0);

  useEffect(() => {
    const timer = setTimeout(() => setTiempoMinimo(true), DURACION_MINIMA_MS);
    return () => clearTimeout(timer);
  }, []);

  // Retira el splash estático del HTML en cuanto React toma el control y
  // empieza a cargar CanvasKit para que el Metal original esté listo cuanto antes.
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
      duration: 1100,
      easing: CURVA_SUAVE,
    });
    corazonEntrada.value = withDelay(
      340,
      withSpring(1, { damping: 13, stiffness: 160, mass: 0.9 })
    );
    latido.value = withDelay(
      1350,
      withRepeat(
        withSequence(
          withTiming(1.1, { duration: 160, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 130, easing: Easing.inOut(Easing.quad) }),
          withTiming(1.06, { duration: 120, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 480, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 1010 })
        ),
        -1,
        false
      )
    );
    pulsoHalo.value = withRepeat(
      withSequence(
        withTiming(0.88, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.52, { duration: 2400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
    texto.value = withDelay(
      640,
      withTiming(1, { duration: 900, easing: CURVA_SUAVE })
    );
    linea.value = withDelay(
      860,
      withTiming(1, { duration: 900, easing: CURVA_SUAVE })
    );

    return () => {
      cancelAnimation(entrada);
      cancelAnimation(corazonEntrada);
      cancelAnimation(latido);
      cancelAnimation(pulsoHalo);
      cancelAnimation(texto);
      cancelAnimation(linea);
    };
  }, [
    reduceMotion,
    entrada,
    corazonEntrada,
    latido,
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

  const estiloEmblema = useAnimatedStyle(() => ({
    opacity: entrada.value,
    transform: [{ scale: interpolate(entrada.value, [0, 1], [0.86, 1]) }],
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
    transform: [{ translateY: interpolate(texto.value, [0, 1], [10, 0]) }],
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
        <View style={styles.emblemaContenedor}>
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

          <Animated.View style={[styles.emblema, estiloEmblema]}>
            {/* Componente Metal original de Reacticx: mismo shader, paleta y props
                que el logo de la app para conservar su diseño y movimiento. */}
            <Metal
              borderWidth={GROSOR_ANILLO}
              bevel={3.5}
              noiseScale={0.88}
              sharpness={2}
              colors={REACTICX_METAL_COLORS}
              borderRadius={RADIO_EMBLEMA}
              style={{
                width: EMBLEMA,
                height: EMBLEMA,
                borderRadius: RADIO_EMBLEMA,
              }}
            >
              <View
                style={[
                  styles.disco,
                  {
                    width: EMBLEMA,
                    height: EMBLEMA,
                    borderRadius: RADIO_EMBLEMA,
                  },
                ]}
              >
                <Animated.View style={[styles.corazon, estiloCorazon]}>
                  <CorazonRutinia size={TAMANO_CORAZON} color="#FFFFFF" />
                </Animated.View>
              </View>
            </Metal>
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
    paddingBottom: 14,
  },
  emblemaContenedor: {
    width: EMBLEMA,
    height: EMBLEMA,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: HALO,
    height: HALO,
    left: (EMBLEMA - HALO) / 2,
    top: (EMBLEMA - HALO) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblema: {
    width: EMBLEMA,
    height: EMBLEMA,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disco: {
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  corazon: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? {
          filter: 'drop-shadow(0 0 12px rgba(255, 150, 90, 0.55))',
        }
      : {
          shadowColor: '#FF965A',
          shadowOpacity: 0.65,
          shadowRadius: 14,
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
    fontSize: 25,
    lineHeight: 32,
    letterSpacing: 4.5,
    paddingLeft: 4.5,
    color: '#F7F3EE',
    textShadowColor: 'rgba(255, 196, 150, 0.16)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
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
