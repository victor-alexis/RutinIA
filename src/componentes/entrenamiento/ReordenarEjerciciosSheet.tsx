/* eslint-disable react-hooks/immutability */
import { memo, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colores, fuentes, noir } from '../../constantes/colores';
import { vibrarBoton, vibrarExito, vibrarTecla } from '../../utilidades/hapticos';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { reordenarEjercicios } from '../../utilidades/reordenar';
import EjercicioGif from './EjercicioGif';
import type { EjercicioState } from './tiposEntrenamiento';

const ROW_HEIGHT = 62;
const ROW_GAP = 8;
const ROW_STEP = ROW_HEIGHT + ROW_GAP;

const SPRING_CFG = {
  damping: 22,
  stiffness: 320,
  mass: 0.55,
};

const SPRING_DROP = {
  damping: 24,
  stiffness: 360,
  mass: 0.55,
  overshootClamping: true,
};

interface Props {
  visible: boolean;
  ejercicios: EjercicioState[];
  etiquetasSuperserie: (string | null)[];
  tieneRutina: boolean;
  onClose: () => void;
  onAplicarOrden: (idsOrdenados: string[], guardarEnRutina: boolean) => void;
}

/**
 * Modal vertical dedicado para reordenar todos los ejercicios de la sesión
 * con arrastre fluido en hilo UI o flechas rápidas de un toque.
 */
export default function ReordenarEjerciciosSheet({
  visible,
  ejercicios,
  etiquetasSuperserie,
  tieneRutina,
  onClose,
  onAplicarOrden,
}: Props) {
  const [claveSincronizada, setClaveSincronizada] = useState('');
  const [ordenIds, setOrdenIds] = useState<string[]>([]);
  const [guardarEnRutina, setGuardarEnRutina] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<number | null>(null);

  const claveActual = visible
    ? ejercicios.map((e) => e.id).join('|')
    : '';

  if (claveActual !== claveSincronizada) {
    setClaveSincronizada(claveActual);
    if (visible) {
      setOrdenIds(ejercicios.map((e) => e.id));
      setGuardarEnRutina(false);
      setDraggingId(null);
      setDragTarget(null);
    }
  }

  const mapaEjercicios = useMemo(() => {
    const mapa = new Map<string, { ej: EjercicioState; superserie: string | null }>();
    ejercicios.forEach((ej, idx) => {
      mapa.set(ej.id, { ej, superserie: etiquetasSuperserie[idx] ?? null });
    });
    return mapa;
  }, [ejercicios, etiquetasSuperserie]);

  const listaOrdenada = useMemo(
    () =>
      ordenIds
        .map((id) => mapaEjercicios.get(id))
        .filter((item): item is { ej: EjercicioState; superserie: string | null } =>
          Boolean(item)
        ),
    [mapaEjercicios, ordenIds]
  );

  const cambioDetectado = useMemo(() => {
    if (ordenIds.length !== ejercicios.length) return false;
    return ordenIds.some((id, idx) => id !== ejercicios[idx]?.id);
  }, [ejercicios, ordenIds]);

  // Shared values del arrastre vertical
  const dragActiveSV = useSharedValue(false);
  const dragFromSV = useSharedValue(-1);
  const dragToSV = useSharedValue(-1);
  const dragTranslateY = useSharedValue(0);
  const dragScale = useSharedValue(1);
  const dragSlotY = useSharedValue(0);
  const totalSV = useSharedValue(listaOrdenada.length);

  useLayoutEffect(() => {
    totalSV.value = listaOrdenada.length;
  }, [listaOrdenada.length, totalSV]);

  useLayoutEffect(() => {
    if (!draggingId) {
      dragActiveSV.value = false;
      dragFromSV.value = -1;
      dragToSV.value = -1;
      dragTranslateY.value = 0;
      dragScale.value = 1;
    }
  }, [draggingId, dragActiveSV, dragFromSV, dragScale, dragToSV, dragTranslateY]);

  const iniciarDrag = useCallback((id: string, from: number) => {
    vibrarBoton(14);
    setDraggingId(id);
    setDragTarget(from);
  }, []);

  const actualizarDestinoDrag = useCallback((destino: number) => {
    vibrarTecla();
    setDragTarget(destino);
  }, []);

  const finalizarDrag = useCallback(
    (from: number, to: number) => {
      if (from !== to && from >= 0 && to >= 0) {
        vibrarExito();
        setOrdenIds((prev) => reordenarEjercicios(prev, from, to));
      } else {
        vibrarTecla();
      }
      setDraggingId(null);
      setDragTarget(null);
    },
    []
  );

  const cancelarDrag = useCallback(() => {
    vibrarTecla();
    setDraggingId(null);
    setDragTarget(null);
  }, []);

  const moverPaso = useCallback((desde: number, delta: -1 | 1) => {
    setOrdenIds((prev) => {
      const hasta = desde + delta;
      if (hasta < 0 || hasta >= prev.length) return prev;
      vibrarTecla();
      return reordenarEjercicios(prev, desde, hasta);
    });
  }, []);

  const draggingIndex = draggingId
    ? listaOrdenada.findIndex((item) => item.ej.id === draggingId)
    : -1;
  const posicionDestino = (dragTarget ?? draggingIndex) + 1;

  const placeholderStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragSlotY.value }],
  }));

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.kicker}>ORDEN DE LA SESIÓN</Text>
                <Text style={styles.title}>Reordenar ejercicios</Text>
                <Text style={styles.subtitle}>
                  Arrastra el tirador o usa las flechas para cambiar el orden
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={10}
                accessibilityLabel="Cerrar reordenamiento"
              >
                <Ionicons name="close" size={18} color={noir.platinum} />
              </Pressable>
            </View>

            {Boolean(draggingId) && (
              <View style={styles.statusBanner}>
                <View style={styles.statusDot} />
                <Text style={styles.statusText}>
                  Moviendo a la posición #{String(posicionDestino).padStart(2, '0')} de{' '}
                  {listaOrdenada.length}
                </Text>
              </View>
            )}

            <ScrollView
              scrollEnabled={!draggingId}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[
                styles.listContent,
                {
                  minHeight:
                    listaOrdenada.length > 0
                      ? listaOrdenada.length * ROW_STEP - ROW_GAP
                      : 0,
                },
              ]}
            >
              {/* Hueco destino discontinuo */}
              {draggingId && draggingIndex >= 0 && (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.placeholder, placeholderStyle]}
                >
                  <Text style={styles.placeholderText}>
                    #{String(posicionDestino).padStart(2, '0')}
                  </Text>
                </Animated.View>
              )}

              {listaOrdenada.map((entry, idx) => (
                <FilaReordenar
                  key={entry.ej.id}
                  id={entry.ej.id}
                  ej={entry.ej}
                  superserie={entry.superserie}
                  index={idx}
                  total={listaOrdenada.length}
                  esArrastrada={draggingId === entry.ej.id}
                  arrastrandoAlguno={Boolean(draggingId)}
                  dragActiveSV={dragActiveSV}
                  dragFromSV={dragFromSV}
                  dragToSV={dragToSV}
                  dragTranslateY={dragTranslateY}
                  dragScale={dragScale}
                  dragSlotY={dragSlotY}
                  totalSV={totalSV}
                  onIniciarDrag={iniciarDrag}
                  onActualizarDestino={actualizarDestinoDrag}
                  onFinalizarDrag={finalizarDrag}
                  onCancelarDrag={cancelarDrag}
                  onMoverPaso={moverPaso}
                />
              ))}
            </ScrollView>

            {tieneRutina && (
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleTitle}>Guardar también en la rutina</Text>
                  <Text style={styles.toggleSub}>
                    Si está desactivado, solo cambiará en la sesión de hoy
                  </Text>
                </View>
                <Switch
                  value={guardarEnRutina}
                  onValueChange={(val) => {
                    vibrarBoton(8);
                    setGuardarEnRutina(val);
                  }}
                  trackColor={{
                    false: 'rgba(255,255,255,0.12)',
                    true: 'rgba(63, 242, 176, 0.42)',
                  }}
                  thumbColor={guardarEnRutina ? noir.mint : '#CBD5E1'}
                />
              </View>
            )}

            <View style={styles.footer}>
              <Pressable
                onPress={() => {
                  vibrarBoton(10);
                  setOrdenIds(ejercicios.map((e) => e.id));
                }}
                disabled={!cambioDetectado}
                style={({ pressed }) => [
                  styles.btnGhost,
                  !cambioDetectado && { opacity: 0.4 },
                  pressed && cambioDetectado && { opacity: 0.72 },
                ]}
              >
                <Text style={styles.btnGhostText}>Restablecer</Text>
              </Pressable>

              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.btnSecondaryText}>Cancelar</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  if (!cambioDetectado) {
                    onClose();
                    return;
                  }
                  vibrarExito();
                  onAplicarOrden(ordenIds, guardarEnRutina);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.btnPrimary,
                  !cambioDetectado && styles.btnPrimaryIdle,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.btnPrimaryText}>
                  {cambioDetectado ? 'Aplicar orden' : 'Listo'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

interface FilaProps {
  id: string;
  ej: EjercicioState;
  superserie: string | null;
  index: number;
  total: number;
  esArrastrada: boolean;
  arrastrandoAlguno: boolean;
  dragActiveSV: SharedValue<boolean>;
  dragFromSV: SharedValue<number>;
  dragToSV: SharedValue<number>;
  dragTranslateY: SharedValue<number>;
  dragScale: SharedValue<number>;
  dragSlotY: SharedValue<number>;
  totalSV: SharedValue<number>;
  onIniciarDrag: (id: string, from: number) => void;
  onActualizarDestino: (destino: number) => void;
  onFinalizarDrag: (from: number, to: number) => void;
  onCancelarDrag: () => void;
  onMoverPaso: (desde: number, delta: -1 | 1) => void;
}

const FilaReordenar = memo(function FilaReordenar({
  id,
  ej,
  superserie,
  index,
  total,
  esArrastrada,
  arrastrandoAlguno,
  dragActiveSV,
  dragFromSV,
  dragToSV,
  dragTranslateY,
  dragScale,
  dragSlotY,
  totalSV,
  onIniciarDrag,
  onActualizarDestino,
  onFinalizarDrag,
  onCancelarDrag,
  onMoverPaso,
}: FilaProps) {
  const nombreLimpio = parsearEjercicioInfo({ nombre: ej.nombre }).nombreLimpio || ej.nombre;
  const gifInfo = obtenerGifEjercicio(nombreLimpio);
  const totalSeries = ej.series.filter((s) => s.estado !== 'no_hecha').length;
  const completadas = ej.series.filter((s) => s.completado && s.estado !== 'no_hecha').length;

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(total > 1)
        .minDistance(2)
        .onStart(() => {
          if (dragActiveSV.value) return;
          dragActiveSV.value = true;
          dragFromSV.value = index;
          dragToSV.value = index;
          dragTranslateY.value = 0;
          dragSlotY.value = index * ROW_STEP;
          dragScale.value = withSpring(1.03, { damping: 18, stiffness: 320, mass: 0.5 });
          scheduleOnRN(onIniciarDrag, id, index);
        })
        .onUpdate((event) => {
          if (!dragActiveSV.value || dragFromSV.value !== index) return;
          const minDy = -index * ROW_STEP;
          const maxDy = Math.max(0, (totalSV.value - 1 - index) * ROW_STEP);
          const clamped = Math.min(maxDy + 12, Math.max(minDy - 12, event.translationY));
          dragTranslateY.value = clamped;

          const destino = Math.min(
            totalSV.value - 1,
            Math.max(0, Math.round(index + clamped / ROW_STEP))
          );
          if (destino !== dragToSV.value) {
            dragToSV.value = destino;
            dragSlotY.value = withSpring(destino * ROW_STEP, SPRING_CFG);
            scheduleOnRN(onActualizarDestino, destino);
          }
        })
        .onEnd(() => {
          if (!dragActiveSV.value || dragFromSV.value !== index) return;
          const from = dragFromSV.value;
          const to = dragToSV.value;
          const targetDy = (to - from) * ROW_STEP;
          dragScale.value = withSpring(1, SPRING_DROP);

          if (Math.abs(targetDy - dragTranslateY.value) < 0.5) {
            scheduleOnRN(onFinalizarDrag, from, to);
            return;
          }
          dragTranslateY.value = withSpring(targetDy, SPRING_DROP, (ok) => {
            if (ok) {
              scheduleOnRN(onFinalizarDrag, from, to);
            } else {
              scheduleOnRN(onCancelarDrag);
            }
          });
        })
        .onFinalize((_event, success) => {
          if (success) return;
          if (!dragActiveSV.value || dragFromSV.value !== index) return;
          dragScale.value = withSpring(1, SPRING_DROP);
          scheduleOnRN(onCancelarDrag);
        }),
    [
      dragActiveSV,
      dragFromSV,
      dragScale,
      dragSlotY,
      dragToSV,
      dragTranslateY,
      id,
      index,
      onActualizarDestino,
      onCancelarDrag,
      onFinalizarDrag,
      onIniciarDrag,
      total,
      totalSV,
    ]
  );

  const animatedStyle = useAnimatedStyle(() => {
    const isDragging = dragActiveSV.value;
    const from = dragFromSV.value;
    const to = dragToSV.value;

    if (isDragging && from === index) {
      return {
        zIndex: 50,
        opacity: 1,
        transform: [
          { translateY: dragTranslateY.value },
          { scale: dragScale.value },
        ],
      };
    }

    let shift = 0;
    if (isDragging && from >= 0 && to >= 0 && from !== to) {
      if (to > from && index > from && index <= to) {
        shift = -ROW_STEP;
      } else if (to < from && index >= to && index < from) {
        shift = ROW_STEP;
      }
    }

    return {
      zIndex: 1,
      opacity: withTiming(isDragging ? 0.84 : 1, { duration: 120 }),
      transform: [
        { translateY: isDragging ? withSpring(shift, SPRING_CFG) : 0 },
        { scale: 1 },
      ],
    };
  }, [index]);

  return (
    <Animated.View
      style={[
        styles.row,
        esArrastrada && styles.rowDragging,
        animatedStyle,
      ]}
    >
      <Text style={styles.indexText}>{String(index + 1).padStart(2, '0')}</Text>

      <View style={styles.thumb}>
        <EjercicioGif
          uri={gifInfo.gifUrl}
          style={{ width: '90%', height: '90%' }}
          contentFit="contain"
          animated={false}
          paused
        />
      </View>

      <View style={styles.info}>
        <View style={styles.nameRow}>
          {Boolean(superserie) && (
            <View style={styles.ssBadge}>
              <Ionicons name="link-outline" size={8} color={noir.champagne} />
              <Text style={styles.ssText}>{superserie}</Text>
            </View>
          )}
          <Text style={styles.name} numberOfLines={1}>
            {nombreLimpio}
          </Text>
        </View>
        <Text style={styles.meta}>
          {completadas}/{totalSeries} {totalSeries === 1 ? 'serie' : 'series'}
        </Text>
      </View>

      <View style={styles.arrowGroup}>
        <Pressable
          onPress={() => onMoverPaso(index, -1)}
          disabled={arrastrandoAlguno || index <= 0}
          hitSlop={6}
          style={[
            styles.arrowBtn,
            (arrastrandoAlguno || index <= 0) && styles.arrowBtnDisabled,
          ]}
          accessibilityLabel={`Subir ${nombreLimpio}`}
        >
          <Ionicons name="chevron-up" size={14} color={noir.platinum} />
        </Pressable>
        <Pressable
          onPress={() => onMoverPaso(index, 1)}
          disabled={arrastrandoAlguno || index >= total - 1}
          hitSlop={6}
          style={[
            styles.arrowBtn,
            (arrastrandoAlguno || index >= total - 1) && styles.arrowBtnDisabled,
          ]}
          accessibilityLabel={`Bajar ${nombreLimpio}`}
        >
          <Ionicons name="chevron-down" size={14} color={noir.platinum} />
        </Pressable>
      </View>

      <GestureDetector gesture={panGesture} touchAction="none">
        <View
          style={[styles.handleArea, esArrastrada && styles.handleAreaActive]}
          accessibilityLabel={`Arrastrar ${nombreLimpio}`}
        >
          <Ionicons
            name="reorder-three-outline"
            size={20}
            color={esArrastrada ? noir.info : 'rgba(255, 255, 255, 0.5)'}
          />
        </View>
      </GestureDetector>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.74)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '86%',
    backgroundColor: noir.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  kicker: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  title: {
    color: noir.text,
    fontFamily: fuentes.black,
    fontSize: 19,
    marginTop: 1,
  },
  subtitle: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 11.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: 'rgba(92, 200, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.28)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: noir.info,
  },
  statusText: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    gap: ROW_GAP,
    paddingVertical: 4,
    position: 'relative',
  },
  placeholder: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    height: ROW_HEIGHT,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(92, 200, 255, 0.55)',
    backgroundColor: 'rgba(92, 200, 255, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  placeholderText: {
    color: 'rgba(92, 200, 255, 0.72)',
    fontFamily: fuentes.black,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  rowDragging: {
    backgroundColor: '#0E1A2A',
    borderColor: noir.info,
    borderWidth: 1.5,
    shadowColor: '#5CC8FF',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 16,
  },
  indexText: {
    width: 20,
    color: noir.muted,
    fontFamily: fuentes.black,
    fontSize: 12,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  thumb: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#05070B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ssBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 209, 102, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.36)',
  },
  ssText: {
    color: noir.champagne,
    fontFamily: fuentes.black,
    fontSize: 8,
  },
  name: {
    flex: 1,
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 13.5,
  },
  meta: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  arrowGroup: {
    flexDirection: 'column',
    gap: 3,
  },
  arrowBtn: {
    width: 26,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBtnDisabled: {
    opacity: 0.22,
  },
  handleArea: {
    width: 34,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleAreaActive: {
    backgroundColor: 'rgba(92, 200, 255, 0.15)',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: colores.borde,
  },
  toggleTitle: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 12.5,
  },
  toggleSub: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 10.5,
    marginTop: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  btnGhost: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    marginRight: 'auto',
  },
  btnGhostText: {
    color: noir.muted,
    fontFamily: fuentes.bold,
    fontSize: 12,
  },
  btnSecondary: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  btnSecondaryText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 12.5,
  },
  btnPrimary: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: noir.mint,
  },
  btnPrimaryIdle: {
    backgroundColor: noir.info,
  },
  btnPrimaryText: {
    color: '#04120B',
    fontFamily: fuentes.black,
    fontSize: 12.5,
  },
});
