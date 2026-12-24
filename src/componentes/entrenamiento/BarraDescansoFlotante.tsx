import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { fuentes, noir } from '../../constantes/colores';
import { vibrarBoton, vibrarFinDescanso } from '../../utilidades/hapticos';
import {
  EstadoDescanso,
  calcularSegundosRestantesDescanso,
} from '../../utilidades/temporizadorDescanso';
import { formatearTiempo } from '../../utilidades/temporizador';

const PRESETS_DESCANSO = [60, 90, 120, 150, 180, 0] as const;

interface Props {
  estado: EstadoDescanso | null;
  posicionSuperior?: boolean;
  onAjustar: (deltaSeg: number) => void;
  onSaltar: () => void;
  onFinalizar: () => void;
  onCambiarDuracionFavorita?: (segundos: number) => void;
}

const BarraDescansoFlotante = memo(function BarraDescansoFlotante({
  estado,
  posicionSuperior = false,
  onAjustar,
  onSaltar,
  onFinalizar,
  onCambiarDuracionFavorita,
}: Props) {
  const [restantes, setRestantes] = useState(0);
  const [mostrarPresets, setMostrarPresets] = useState(false);
  const [finalizadoVisible, setFinalizadoVisible] = useState(false);
  const yaNotificoFinRef = useRef(false);
  const timeoutFinRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progresoSV = useSharedValue(1);

  useEffect(() => {
    if (timeoutFinRef.current) {
      clearTimeout(timeoutFinRef.current);
      timeoutFinRef.current = null;
    }

    if (!estado || !estado.activo) {
      yaNotificoFinRef.current = false;
      setFinalizadoVisible(false);
      setMostrarPresets(false);
      return;
    }

    yaNotificoFinRef.current = false;
    setFinalizadoVisible(false);

    const tick = () => {
      const segs = calcularSegundosRestantesDescanso(estado);
      setRestantes(segs);
      const ratio = estado.duracionTotalSeg > 0 ? Math.min(1, segs / estado.duracionTotalSeg) : 0;
      progresoSV.value = withTiming(ratio, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
      });

      if (segs <= 0 && !yaNotificoFinRef.current) {
        yaNotificoFinRef.current = true;
        setFinalizadoVisible(true);
        vibrarFinDescanso();
        timeoutFinRef.current = setTimeout(() => {
          setFinalizadoVisible(false);
          onFinalizar();
        }, 2200);
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => {
      clearInterval(interval);
      if (timeoutFinRef.current) {
        clearTimeout(timeoutFinRef.current);
        timeoutFinRef.current = null;
      }
    };
  }, [estado, onFinalizar, progresoSV]);

  const barraStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, progresoSV.value * 100))}%`,
  }));

  if (!estado || (!estado.activo && !finalizadoVisible)) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      style={[
        styles.wrapper,
        posicionSuperior && styles.wrapperSuperior,
        finalizadoVisible && styles.wrapperListo,
      ]}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={() => {
            vibrarBoton(8);
            setMostrarPresets((prev) => !prev);
          }}
          style={styles.infoWrap}
          accessibilityRole="button"
          accessibilityLabel="Configurar duración de descanso"
        >
          <View style={[styles.iconBox, finalizadoVisible && styles.iconBoxListo]}>
            <Ionicons
              name={finalizadoVisible ? 'flash' : 'timer-outline'}
              size={15}
              color={finalizadoVisible ? '#04120B' : noir.info}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={[styles.titulo, finalizadoVisible && styles.tituloListo]}
              numberOfLines={1}
            >
              {finalizadoVisible ? '¡Listo para la siguiente serie!' : `Descanso · ${estado.nombreEjercicio}`}
            </Text>
            {Boolean(estado.etiquetaSiguiente) && !finalizadoVisible && (
              <Text style={styles.subtitulo} numberOfLines={1}>
                Siguiente: {estado.etiquetaSiguiente}
              </Text>
            )}
          </View>
        </Pressable>

        {!finalizadoVisible ? (
          <View style={styles.controlsRow}>
            <Text style={styles.tiempo}>{formatearTiempo(restantes)}</Text>
            <Pressable
              onPress={() => {
                vibrarBoton(10);
                onAjustar(-15);
              }}
              hitSlop={6}
              style={styles.ctrlBtn}
              accessibilityLabel="Restar 15 segundos"
            >
              <Text style={styles.ctrlBtnText}>-15</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                vibrarBoton(10);
                onAjustar(15);
              }}
              hitSlop={6}
              style={styles.ctrlBtn}
              accessibilityLabel="Sumar 15 segundos"
            >
              <Text style={styles.ctrlBtnText}>+15</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                vibrarBoton(10);
                onSaltar();
              }}
              hitSlop={6}
              style={[styles.ctrlBtn, styles.skipBtn]}
              accessibilityLabel="Saltar descanso"
            >
              <Text style={styles.skipBtnText}>Saltar</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={onFinalizar}
            hitSlop={6}
            style={[styles.ctrlBtn, styles.okBtn]}
          >
            <Text style={styles.okBtnText}>OK</Text>
          </Pressable>
        )}
      </View>

      {!finalizadoVisible && (
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, barraStyle]}>
            <LinearGradient
              colors={[noir.info, '#2DD4BF', noir.mint]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>
      )}

      {mostrarPresets && !finalizadoVisible && (
        <View style={styles.presetsRow}>
          {PRESETS_DESCANSO.map((seg) => {
            const activo = estado.duracionTotalSeg === seg;
            return (
              <Pressable
                key={seg}
                onPress={() => {
                  vibrarBoton(10);
                  onCambiarDuracionFavorita?.(seg);
                  setMostrarPresets(false);
                }}
                style={[styles.presetChip, activo && styles.presetChipActivo]}
              >
                <Text style={[styles.presetText, activo && styles.presetTextActivo]}>
                  {seg === 0 ? 'Off' : `${seg}s`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Animated.View>
  );
});

export default BarraDescansoFlotante;

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.34)',
    backgroundColor: 'rgba(11, 16, 25, 0.96)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 7,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.34,
    shadowRadius: 14,
    elevation: 10,
  },
  wrapperSuperior: {
    marginHorizontal: 14,
    marginBottom: 4,
  },
  wrapperListo: {
    borderColor: 'rgba(63, 242, 176, 0.65)',
    backgroundColor: 'rgba(10, 28, 22, 0.96)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  infoWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: 'rgba(92, 200, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxListo: {
    backgroundColor: noir.mint,
    borderColor: noir.mint,
  },
  titulo: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 11.5,
  },
  tituloListo: {
    color: noir.mint,
  },
  subtitulo: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9.5,
    marginTop: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tiempo: {
    color: noir.info,
    fontFamily: fuentes.black,
    fontSize: 15,
    marginRight: 3,
    fontVariant: ['tabular-nums'],
  },
  ctrlBtn: {
    minWidth: 32,
    height: 28,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  skipBtn: {
    backgroundColor: 'rgba(92, 200, 255, 0.12)',
    borderColor: 'rgba(92, 200, 255, 0.3)',
  },
  skipBtnText: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 10,
  },
  okBtn: {
    backgroundColor: noir.mint,
    borderColor: noir.mint,
  },
  okBtnText: {
    color: '#04120B',
    fontFamily: fuentes.black,
    fontSize: 10.5,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  presetsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 2,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActivo: {
    borderColor: noir.info,
    backgroundColor: 'rgba(92, 200, 255, 0.16)',
  },
  presetText: {
    color: noir.muted,
    fontFamily: fuentes.bold,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  presetTextActivo: {
    color: noir.info,
  },
});
