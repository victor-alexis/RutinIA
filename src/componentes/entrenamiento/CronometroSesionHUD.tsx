import { memo, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { noir } from '../../constantes/colores';
import {
  EstadoTimer,
  calcularSegundosTranscurridos,
  formatearTiempo,
} from '../../utilidades/temporizador';
import { styles } from './EjecutarEntrenamientoModal.estilos';

interface Props {
  visible: boolean;
  estadoTimer: EstadoTimer | null;
  nombrePlan?: string | null;
  nombreRutina: string;
  diaTexto: string;
  totalSeriesEnSesion: number;
  totalSeriesCompletadas: number;
  modoCompactoHero: boolean;
  gutter: number;
  onToggleCompactoHero: () => void;
  onMinimizar: () => void;
  onTogglePausa: () => void;
  onTerminar: () => void;
}

/**
 * Cabecera HUD de la sesión activa.
 * Aísla el `setInterval` de 1 segundo para que el cronómetro jamás re-renderice
 * la tabla de series ni el teclado numérico.
 */
const CronometroSesionHUD = memo(function CronometroSesionHUD({
  visible,
  estadoTimer,
  nombrePlan,
  nombreRutina,
  diaTexto,
  totalSeriesEnSesion,
  totalSeriesCompletadas,
  modoCompactoHero,
  gutter,
  onToggleCompactoHero,
  onMinimizar,
  onTogglePausa,
  onTerminar,
}: Props) {
  const [segundos, setSegundos] = useState(() =>
    estadoTimer ? calcularSegundosTranscurridos(estadoTimer) : 0
  );

  useEffect(() => {
    if (!visible || !estadoTimer) return;
    setSegundos(calcularSegundosTranscurridos(estadoTimer));
    if (estadoTimer.pausado) return;
    const interval = setInterval(() => {
      setSegundos(calcularSegundosTranscurridos(estadoTimer));
    }, 1000);
    return () => clearInterval(interval);
  }, [visible, estadoTimer]);

  const pct =
    totalSeriesEnSesion > 0
      ? Math.min(100, Math.round((totalSeriesCompletadas / totalSeriesEnSesion) * 100))
      : 0;

  const progresoSV = useSharedValue(pct);
  useEffect(() => {
    progresoSV.value = withTiming(pct, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [pct, progresoSV]);

  const barraAnimadaStyle = useAnimatedStyle(() => ({
    width: `${progresoSV.value}%`,
  }));

  const pausado = Boolean(estadoTimer?.pausado);

  return (
    <View style={[styles.focusHeaderShell, { paddingHorizontal: gutter }]}>
      <View style={styles.focusTopBar}>
        <Pressable
          onPress={onMinimizar}
          hitSlop={10}
          style={styles.focusChevronBtn}
          accessibilityRole="button"
          accessibilityLabel="Minimizar entrenamiento"
        >
          <Ionicons name="chevron-down" size={18} color={noir.platinum} />
        </Pressable>

        <Pressable
          onPress={onTogglePausa}
          style={[
            styles.focusTimerPill,
            pausado && styles.focusTimerPillPaused,
          ]}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={
            pausado
              ? 'Cronómetro pausado, toca para reanudar'
              : 'Cronómetro en curso, toca para pausar'
          }
        >
          <View style={[styles.focusLiveDot, pausado && styles.focusLiveDotPaused]} />
          <Ionicons
            name="stopwatch-outline"
            size={14}
            color={pausado ? noir.champagne : noir.mint}
          />
          <Text style={[styles.focusTimerText, pausado && styles.focusTimerTextPaused]}>
            {formatearTiempo(segundos)}
          </Text>
          {pausado && (
            <View style={[styles.focusTimerStatusPill, styles.focusTimerStatusPillPaused]}>
              <Text style={[styles.focusTimerStatusText, styles.focusTimerStatusTextPaused]}>
                PAUSA
              </Text>
            </View>
          )}
        </Pressable>

        <View style={styles.focusHeaderActions}>
          <Pressable
            onPress={onToggleCompactoHero}
            style={styles.focusTimerIconBtn}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={
              modoCompactoHero ? 'Expandir vista anatómica' : 'Activar modo compacto'
            }
          >
            <Ionicons
              name={modoCompactoHero ? 'expand-outline' : 'contract-outline'}
              size={14}
              color={modoCompactoHero ? noir.info : noir.platinum}
            />
          </Pressable>
          <Pressable
            onPress={onTogglePausa}
            style={[
              styles.focusTimerIconBtn,
              pausado && styles.focusTimerIconBtnPaused,
            ]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={pausado ? 'Reanudar sesión' : 'Pausar sesión'}
          >
            <Ionicons
              name={pausado ? 'play' : 'pause'}
              size={14}
              color={pausado ? noir.champagne : noir.platinum}
            />
          </Pressable>
          <Pressable
            onPress={onTerminar}
            style={styles.focusTerminarBtn}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Terminar entrenamiento"
          >
            <Ionicons name="close" size={12} color="#F7B6C1" />
            <Text style={styles.focusTerminarBtnText}>Terminar</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.focusContextStrip}>
        <View style={styles.focusContextLeft}>
          {Boolean(nombrePlan) && (
            <View style={styles.focusPlanRow}>
              <View style={styles.focusPlanDot} />
              <Text style={styles.focusPlanText} numberOfLines={1}>
                {nombrePlan}
              </Text>
            </View>
          )}
          <Text style={styles.focusRoutineTitle} numberOfLines={1}>
            {nombreRutina}
          </Text>
        </View>
        <View style={styles.focusDayPill}>
          <Ionicons name="calendar-outline" size={11} color={noir.muted} />
          <Text style={styles.focusDayText} numberOfLines={1}>
            {diaTexto}
          </Text>
        </View>
      </View>

      {/* Barra de progreso global animada */}
      <View
        style={styles.focusProgressWrap}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        <View style={styles.focusProgressTrack}>
          {pct > 0 && (
            <Animated.View style={[styles.focusProgressFillWrap, barraAnimadaStyle]}>
              <LinearGradient
                colors={
                  pct >= 100
                    ? ['#2DD4BF', noir.mint, '#B8FFE6']
                    : [noir.info, '#2DD4BF', noir.mint]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
              />
              {pct < 100 && <View style={styles.focusProgressTip} />}
            </Animated.View>
          )}
        </View>
      </View>
    </View>
  );
});

export default CronometroSesionHUD;
