/* eslint-disable react-hooks/immutability */
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  FadeOutUp,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { fuentes, noir } from '../../constantes/colores';
import { vibrarBoton, vibrarExito, vibrarTecla } from '../../utilidades/hapticos';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { useLayout } from '../../hooks/useLayout';
import EjercicioGif from './EjercicioGif';

interface EjercicioCarruselItem {
  id: string;
  nombre: string;
  completado: boolean;
  totalSeries: number;
  seriesCompletadas: number;
  origenSesion?: 'rutina' | 'solo_hoy';
  superserieEtiqueta?: string | null;
}

interface Props {
  ejercicios: EjercicioCarruselItem[];
  activoIndex: number;
  onSelectEjercicio: (index: number) => void;
  /** Cambia el orden de los ejercicios durante la sesión en vivo. */
  onReordenar?: (desde: number, hasta: number) => void;
  /** Abre el modal dedicado de reordenamiento vertical de toda la rutina. */
  onAbrirReordenarLista?: () => void;
  /** Se dispara al comenzar a arrastrar una tarjeta (útil para cerrar el teclado). */
  onDragStart?: () => void;
  /** Notifica cuando inicia o termina el arrastre (para bloquear scroll vertical padre). */
  onDragStateChange?: (arrastrando: boolean) => void;
  onAddEjercicio?: () => void;
  /** En resumen/lectura se deshabilita el arrastre y las acciones de mover. */
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
}

const CARD_GAP = 6;
const CARD_PADDING = 2;
const ADD_BUTTON_WIDTH = 68;
const LONG_PRESS_MS = 200;
const DRAG_SCALE = 1.07;
const DRAG_LIFT_Y = -7;
const EDGE_THRESHOLD = 46;
const AUTO_SCROLL_MAX_PX_FRAME = 10;
const SLOT_HYSTERESIS = 6;
const RUBBER_BAND_MAX = 18;

const SPRING_SHIFT = {
  damping: 22,
  stiffness: 310,
  mass: 0.6,
};

const SPRING_DROP = {
  damping: 24,
  stiffness: 360,
  mass: 0.55,
  overshootClamping: true,
};

const WEB_NO_CALLOUT_STYLE: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      } as unknown as ViewStyle)
    : undefined;

function clampWorklet(val: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, val));
}

function aplicarRubberBand(val: number, min: number, max: number): number {
  'worklet';
  if (val < min) {
    const exceso = min - val;
    return min - (exceso * RUBBER_BAND_MAX) / (exceso + RUBBER_BAND_MAX);
  }
  if (val > max) {
    const exceso = val - max;
    return max + (exceso * RUBBER_BAND_MAX) / (exceso + RUBBER_BAND_MAX);
  }
  return val;
}

/**
 * Índice de la tarjeta que contiene una coordenada horizontal del contenido.
 * Si cae fuera de las tarjetas (por ejemplo sobre `+ Añadir`), devuelve `-1`.
 */
function indiceEnPosicion(
  x: number,
  offsets: number[],
  widths: number[]
): number {
  'worklet';
  if (offsets.length === 0) return -1;
  for (let i = 0; i < offsets.length; i += 1) {
    if (
      x >= offsets[i] - CARD_GAP / 2 &&
      x <= offsets[i] + widths[i] + CARD_GAP / 2
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Desplazamiento horizontal (en coordenadas de contenido) que debe recorrer
 * la tarjeta arrastrada para encajar en su nueva posición `to`.
 */
function calcularDesplazamientoSoltar(
  from: number,
  to: number,
  offsets: number[],
  widths: number[]
): number {
  'worklet';
  if (to === from || from < 0 || from >= offsets.length) return 0;

  const anchoArrastrado = widths[from] + CARD_GAP;
  let baseDestino: number;

  if (to > from) {
    baseDestino =
      to + 1 < offsets.length
        ? offsets[to + 1] - anchoArrastrado
        : offsets[offsets.length - 1] +
          widths[widths.length - 1] +
          CARD_GAP -
          anchoArrastrado;
  } else {
    baseDestino = offsets[to];
  }

  return baseDestino - offsets[from];
}

/**
 * Calcula el destino comparando el borde izquierdo actual del clon con cada
 * hueco válido (`slotLeft`), con histéresis para evitar saltos nerviosos.
 */
function calcularIndiceDestino(
  from: number,
  dx: number,
  currentTo: number,
  offsets: number[],
  widths: number[]
): number {
  'worklet';
  if (from < 0 || from >= offsets.length) return from;

  const draggedLeft = offsets[from] + dx;
  const currentSafe =
    currentTo >= 0 && currentTo < offsets.length ? currentTo : from;

  let bestIdx = currentSafe;
  let bestDist = Math.abs(
    draggedLeft -
      (offsets[from] +
        calcularDesplazamientoSoltar(from, currentSafe, offsets, widths))
  );

  for (let k = 0; k < offsets.length; k += 1) {
    if (k === currentSafe) continue;
    const slotLeft =
      offsets[from] + calcularDesplazamientoSoltar(from, k, offsets, widths);
    const dist = Math.abs(draggedLeft - slotLeft);
    if (dist + SLOT_HYSTERESIS < bestDist) {
      bestDist = dist;
      bestIdx = k;
    }
  }

  return bestIdx;
}

/**
 * Filmstrip horizontal de ejercicios con drag-and-drop en hilo UI:
 * - Física spring + elevación + inclinación sutil por velocidad
 * - Vecinas desplazadas en hilo UI sin latencia JS ni parpadeo al soltar
 * - Indicador luminoso de hueco destino (`#02`)
 * - Auto-scroll cuadrático a 60 fps por proximidad a bordes con glow lateral
 * - Hápticos diferenciados al levantar, cruzar hueco y fijar
 * - Acceso rápido al modal vertical de reordenamiento (`swap-vertical-outline`)
 */
export default function CarruselEjerciciosEncabezado({
  ejercicios,
  activoIndex,
  onSelectEjercicio,
  onReordenar,
  onAbrirReordenarLista,
  onDragStart,
  onDragStateChange,
  onAddEjercicio,
  deshabilitado = false,
  style,
}: Props) {
  const { isCompact } = useLayout();
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollWrapDomRef = useRef<View | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [scrollWrapLayout, setScrollWrapLayout] = useState({ x: 0, y: 0 });

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<number | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{
    left: number;
    width: number;
  } | null>(null);
  const [suppressPressUntil, setSuppressPressUntil] = useState(0);

  const draggingRef = useRef(false);
  const scrollOffsetRef = useRef(0);

  useEffect(() => {
    draggingRef.current = Boolean(draggingId);
  }, [draggingId]);

  const prevDraggingRef = useRef<string | null>(null);
  useEffect(() => {
    const activo = Boolean(draggingId);
    const estabaActivo = Boolean(prevDraggingRef.current);
    prevDraggingRef.current = draggingId;
    if (activo && !estabaActivo) {
      onDragStart?.();
    }
    if (activo !== estabaActivo) {
      onDragStateChange?.(activo);
    }
  }, [draggingId, onDragStart, onDragStateChange]);

  useEffect(
    () => () => {
      onDragStateChange?.(false);
    },
    [onDragStateChange]
  );

  const total = ejercicios.length;
  const safeIndex = Math.min(Math.max(activoIndex, 0), Math.max(total - 1, 0));

  const activeWidth = isCompact ? 136 : 150;
  const inactiveWidth = isCompact ? 98 : 108;
  const cardHeight = isCompact ? 50 : 54;

  const widths = useMemo(
    () =>
      Array.from({ length: total }, (_, index) =>
        index === safeIndex ? activeWidth : inactiveWidth
      ),
    [activeWidth, inactiveWidth, safeIndex, total]
  );

  const cardWidthFor = useCallback(
    (index: number) => widths[index] ?? inactiveWidth,
    [inactiveWidth, widths]
  );

  const offsets = useMemo(() => {
    const result: number[] = [];
    let x = 0;
    for (let index = 0; index < widths.length; index += 1) {
      result.push(x);
      x += widths[index] + CARD_GAP;
    }
    return result;
  }, [widths]);

  const tarjetasTotalWidth =
    total > 0
      ? offsets[total - 1] + widths[total - 1] + CARD_PADDING * 2
      : 0;
  const contenidoTotal =
    tarjetasTotalWidth +
    (onAddEjercicio && total > 0 ? CARD_GAP + ADD_BUTTON_WIDTH : 0);

  const draggingIndex = useMemo(() => {
    if (!draggingId) return -1;
    return ejercicios.findIndex((item) => item.id === draggingId);
  }, [draggingId, ejercicios]);

  const ejercicioArrastrado =
    draggingIndex >= 0 ? ejercicios[draggingIndex] : null;
  const nombreArrastradoLimpio = ejercicioArrastrado
    ? parsearEjercicioInfo({ nombre: ejercicioArrastrado.nombre }).nombreLimpio ||
      ejercicioArrastrado.nombre
    : '';

  // ── Shared values 100% en hilo UI ─────────────────────────────────────────
  const dragScreenX = useSharedValue(0);
  const dragLiftY = useSharedValue(0);
  const dragScale = useSharedValue(1);
  const dragTiltDeg = useSharedValue(0);
  const dragActiveSV = useSharedValue(false);
  const dragFromSV = useSharedValue(-1);
  const dragToSV = useSharedValue(-1);
  const dragShiftWidthSV = useSharedValue(0);
  const dragSlotX = useSharedValue(0);
  const dragOffsetInicioSV = useSharedValue(0);
  const lastTranslationSV = useSharedValue(0);
  const scrollOffsetSV = useSharedValue(0);
  const edgeSpeedSV = useSharedValue(0);
  const offsetsSV = useSharedValue<number[]>([]);
  const widthsSV = useSharedValue<number[]>([]);
  const idsSV = useSharedValue<string[]>([]);
  const scrollWrapXSV = useSharedValue(0);
  const viewportSV = useSharedValue(0);
  const maxContentSV = useSharedValue(0);

  useEffect(() => {
    offsetsSV.value = offsets;
    widthsSV.value = widths;
    idsSV.value = ejercicios.map((item) => item.id);
    scrollWrapXSV.value = scrollWrapLayout.x;
    maxContentSV.value = tarjetasTotalWidth;
  }, [
    ejercicios,
    idsSV,
    maxContentSV,
    offsets,
    offsetsSV,
    scrollWrapLayout.x,
    scrollWrapXSV,
    tarjetasTotalWidth,
    widths,
    widthsSV,
  ]);

  useEffect(() => {
    viewportSV.value = viewportWidth;
  }, [viewportSV, viewportWidth]);

  // Reinicia los shared values de arrastre en el mismo frame en que React
  // commits el nuevo orden para eliminar cualquier flash de 1 frame al soltar.
  useLayoutEffect(() => {
    if (!draggingId) {
      dragActiveSV.value = false;
      dragFromSV.value = -1;
      dragToSV.value = -1;
      dragShiftWidthSV.value = 0;
      edgeSpeedSV.value = 0;
      dragScreenX.value = 0;
      dragLiftY.value = 0;
      dragScale.value = 1;
      dragTiltDeg.value = 0;
    }
  }, [
    draggingId,
    dragActiveSV,
    dragFromSV,
    dragLiftY,
    dragScale,
    dragScreenX,
    dragShiftWidthSV,
    dragTiltDeg,
    dragToSV,
    edgeSpeedSV,
  ]);

  // Centra la tarjeta activa al cambiar de ejercicio o tamaño de lista.
  const prevActivoIdRef = useRef<string | null>(null);
  const prevTotalRef = useRef(0);
  const hasCenteredRef = useRef(false);
  const activoId = ejercicios[safeIndex]?.id ?? null;

  useEffect(() => {
    if (viewportWidth <= 0 || total === 0 || draggingId) return;

    const debeCentrar =
      !hasCenteredRef.current ||
      activoId !== prevActivoIdRef.current ||
      total !== prevTotalRef.current;

    prevActivoIdRef.current = activoId;
    prevTotalRef.current = total;

    if (!debeCentrar) return;
    hasCenteredRef.current = true;

    const timeout = setTimeout(() => {
      const width = cardWidthFor(safeIndex);
      const x = (offsets[safeIndex] ?? 0) + CARD_PADDING;
      scrollRef.current?.scrollTo({
        x: Math.max(0, x - (viewportWidth - width) / 2),
        animated: true,
      });
    }, 60);
    return () => clearTimeout(timeout);
  }, [
    activoId,
    cardWidthFor,
    draggingId,
    offsets,
    safeIndex,
    total,
    viewportWidth,
  ]);

  // Bloquea en Web/PWA el scroll táctil nativo mientras hay un arrastre activo.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const node = scrollWrapDomRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const prevenirScrollArrastre = (event: TouchEvent) => {
      if (draggingRef.current && event.cancelable) {
        event.preventDefault();
      }
    };

    node.addEventListener('touchmove', prevenirScrollArrastre, { passive: false });
    return () => {
      node.removeEventListener('touchmove', prevenirScrollArrastre);
    };
  }, []);

  // ── Acciones JS invocadas con scheduleOnRN ─────────────────────────────────
  const activarArrastre = useCallback(
    (id: string, from: number, left: number, width: number) => {
      setSuppressPressUntil(Date.now() + 700);
      setDraggingId(id);
      setDragTarget(from);
      setDragOrigin({ left, width });
      vibrarBoton(16);
    },
    []
  );

  const notificarCruce = useCallback((destino: number) => {
    setDragTarget(destino);
    vibrarTecla();
  }, []);

  const finalizarEstado = useCallback(
    (from: number, to: number) => {
      setSuppressPressUntil(Date.now() + 450);
      if (from !== to) {
        vibrarExito();
        onReordenar?.(from, to);
      } else {
        vibrarTecla();
      }
      // React 19 agrupa estos updates en un solo commit junto con el reordenado.
      setDraggingId(null);
      setDragTarget(null);
      setDragOrigin(null);
    },
    [onReordenar]
  );

  const cancelarEstado = useCallback(() => {
    setSuppressPressUntil(Date.now() + 450);
    vibrarTecla();
    setDraggingId(null);
    setDragTarget(null);
    setDragOrigin(null);
  }, []);

  const puedeReordenar =
    !deshabilitado && total > 1 && Boolean(onReordenar);

  // ── Gesto de arrastre horizontal con física 100% en hilo UI ──────────────
  const gestoArrastre = useMemo(
    () =>
      Gesture.Pan()
        .enabled(puedeReordenar)
        .activateAfterLongPress(LONG_PRESS_MS)
        .shouldCancelWhenOutside(false)
        .onStart((event) => {
          if (!puedeReordenar || dragActiveSV.value) return;
          const offset = scrollOffsetSV.value;
          const xContenido = event.x + offset - CARD_PADDING;
          const from = indiceEnPosicion(
            xContenido,
            offsetsSV.value,
            widthsSV.value
          );
          if (from < 0) return;
          const id = idsSV.value[from];
          if (!id) return;

          const width = widthsSV.value[from];
          const left =
            scrollWrapXSV.value +
            CARD_PADDING +
            offsetsSV.value[from] -
            offset;

          dragFromSV.value = from;
          dragToSV.value = from;
          dragShiftWidthSV.value = width + CARD_GAP;
          dragSlotX.value = offsetsSV.value[from];
          dragActiveSV.value = true;
          dragScreenX.value = 0;
          lastTranslationSV.value = 0;
          dragOffsetInicioSV.value = offset;
          edgeSpeedSV.value = 0;

          dragLiftY.value = withSpring(DRAG_LIFT_Y, {
            damping: 18,
            stiffness: 320,
            mass: 0.5,
          });
          dragScale.value = withSpring(DRAG_SCALE, {
            damping: 16,
            stiffness: 300,
            mass: 0.5,
          });
          dragTiltDeg.value = 0;

          scheduleOnRN(activarArrastre, id, from, left, width);
        })
        .onUpdate((event) => {
          if (!dragActiveSV.value || dragFromSV.value < 0) return;
          const from = dragFromSV.value;
          const fromOffset = offsetsSV.value[from];
          const fromWidth = widthsSV.value[from];

          // Clamp elástico (rubber-band) respecto al área visible del carrusel
          const inicioVis = fromOffset - dragOffsetInicioSV.value;
          const minTx = -inicioVis;
          const maxTx = Math.max(minTx, viewportSV.value - fromWidth - inicioVis);
          const clampedTx = aplicarRubberBand(event.translationX, minTx, maxTx);

          dragScreenX.value = clampedTx;
          lastTranslationSV.value = clampedTx;

          // Seguimiento vertical sutil y amortiguado para sensación física de agarre
          dragLiftY.value = DRAG_LIFT_Y + clampWorklet(event.translationY * 0.14, -10, 6);

          // Inclinación sutil dependiente de la velocidad horizontal
          const targetTilt = clampWorklet(event.velocityX / 450, -3, 3);
          dragTiltDeg.value = withTiming(targetTilt, { duration: 90 });

          const desplazamientoScroll =
            scrollOffsetSV.value - dragOffsetInicioSV.value;
          const dx = clampedTx + desplazamientoScroll;

          const destino = calcularIndiceDestino(
            from,
            dx,
            dragToSV.value,
            offsetsSV.value,
            widthsSV.value
          );
          if (destino !== dragToSV.value) {
            dragToSV.value = destino;
            const slotOffset =
              fromOffset +
              calcularDesplazamientoSoltar(
                from,
                destino,
                offsetsSV.value,
                widthsSV.value
              );
            dragSlotX.value = withSpring(slotOffset, SPRING_SHIFT);
            scheduleOnRN(notificarCruce, destino);
          }

          // Velocidad cuadrática continua de auto-scroll en bordes
          const izquierda = inicioVis + clampedTx;
          const derecha = izquierda + fromWidth;
          if (izquierda < EDGE_THRESHOLD) {
            const p = clampWorklet((EDGE_THRESHOLD - izquierda) / EDGE_THRESHOLD, 0, 1);
            edgeSpeedSV.value = -(p * p);
          } else if (derecha > viewportSV.value - EDGE_THRESHOLD) {
            const p = clampWorklet(
              (derecha - (viewportSV.value - EDGE_THRESHOLD)) / EDGE_THRESHOLD,
              0,
              1
            );
            edgeSpeedSV.value = p * p;
          } else {
            edgeSpeedSV.value = 0;
          }
        })
        .onEnd(() => {
          if (!dragActiveSV.value || dragFromSV.value < 0) return;
          const from = dragFromSV.value;
          const to = dragToSV.value;
          const dxSoltar = calcularDesplazamientoSoltar(
            from,
            to,
            offsetsSV.value,
            widthsSV.value
          );
          const desplazamientoScroll =
            scrollOffsetSV.value - dragOffsetInicioSV.value;
          const targetScreenX = dxSoltar - desplazamientoScroll;

          edgeSpeedSV.value = 0;
          dragLiftY.value = withSpring(0, SPRING_DROP);
          dragScale.value = withSpring(1, SPRING_DROP);
          dragTiltDeg.value = withSpring(0, SPRING_DROP);

          if (Math.abs(targetScreenX - dragScreenX.value) < 0.5) {
            scheduleOnRN(finalizarEstado, from, to);
            return;
          }

          dragScreenX.value = withSpring(
            targetScreenX,
            SPRING_DROP,
            (terminado) => {
              if (terminado) {
                scheduleOnRN(finalizarEstado, from, to);
              } else {
                scheduleOnRN(cancelarEstado);
              }
            }
          );
        })
        .onFinalize((_event, success) => {
          if (success) return;
          if (!dragActiveSV.value) return;
          edgeSpeedSV.value = 0;
          dragLiftY.value = withSpring(0, SPRING_DROP);
          dragScale.value = withSpring(1, SPRING_DROP);
          dragTiltDeg.value = withSpring(0, SPRING_DROP);
          scheduleOnRN(cancelarEstado);
        }),
    [
      activarArrastre,
      cancelarEstado,
      dragActiveSV,
      dragFromSV,
      dragLiftY,
      dragOffsetInicioSV,
      dragScale,
      dragScreenX,
      dragShiftWidthSV,
      dragSlotX,
      dragTiltDeg,
      dragToSV,
      edgeSpeedSV,
      finalizarEstado,
      idsSV,
      lastTranslationSV,
      notificarCruce,
      offsetsSV,
      puedeReordenar,
      scrollOffsetSV,
      scrollWrapXSV,
      viewportSV,
      widthsSV,
    ]
  );

  // Mantiene el destino y el hueco sincronizados durante auto-scroll.
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = event.nativeEvent.contentOffset.x;
    scrollOffsetSV.value = x;
    scrollOffsetRef.current = x;

    if (!draggingRef.current || dragFromSV.value < 0) return;

    const dx = lastTranslationSV.value + (x - dragOffsetInicioSV.value);
    const from = dragFromSV.value;
    const destino = calcularIndiceDestino(
      from,
      dx,
      dragToSV.value,
      offsets,
      widths
    );
    if (destino !== dragToSV.value) {
      dragToSV.value = destino;
      const slotOffset =
        offsets[from] +
        calcularDesplazamientoSoltar(from, destino, offsets, widths);
      dragSlotX.value = withSpring(slotOffset, SPRING_SHIFT);
      notificarCruce(destino);
    }
  };

  // Auto-scroll continuo a 60 fps usando requestAnimationFrame.
  useEffect(() => {
    if (!draggingId) return;
    let frameId = 0;
    const paso = () => {
      const speed = edgeSpeedSV.value;
      if (Math.abs(speed) > 0.01) {
        const maxBase = Math.max(0, tarjetasTotalWidth - viewportWidth);
        const actual = scrollOffsetRef.current;
        const delta = speed * AUTO_SCROLL_MAX_PX_FRAME;
        const siguiente = Math.min(
          maxBase,
          Math.max(0, actual + delta)
        );
        if (Math.abs(siguiente - actual) > 0.25) {
          scrollOffsetRef.current = siguiente;
          scrollOffsetSV.value = siguiente;
          scrollRef.current?.scrollTo({ x: siguiente, animated: false });
        }
      }
      frameId = requestAnimationFrame(paso);
    };
    frameId = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frameId);
  }, [contenidoTotal, draggingId, edgeSpeedSV, scrollOffsetSV, tarjetasTotalWidth, viewportWidth]);

  const irA = useCallback(
    (index: number) => {
      if (Date.now() < suppressPressUntil) return;
      if (draggingId) return;
      if (index < 0 || index >= total || index === safeIndex) return;
      vibrarBoton();
      onSelectEjercicio(index);
    },
    [draggingId, onSelectEjercicio, safeIndex, suppressPressUntil, total]
  );

  const moverConAccesibilidad = useCallback(
    (desde: number, hasta: number) => {
      if (deshabilitado || desde === hasta) return;
      if (hasta < 0 || hasta >= total) return;
      vibrarExito();
      onReordenar?.(desde, hasta);
    },
    [deshabilitado, onReordenar, total]
  );

  const estiloClone = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragScreenX.value },
      { translateY: dragLiftY.value },
      { scale: dragScale.value },
      { rotateZ: `${dragTiltDeg.value}deg` },
    ],
  }));

  const estiloSlot = useAnimatedStyle(() => ({
    transform: [{ translateX: dragSlotX.value }],
  }));

  const estiloGlowIzq = useAnimatedStyle(() => ({
    opacity: edgeSpeedSV.value < -0.05 ? Math.min(1, -edgeSpeedSV.value * 1.4) : 0,
  }));

  const estiloGlowDer = useAnimatedStyle(() => ({
    opacity: edgeSpeedSV.value > 0.05 ? Math.min(1, edgeSpeedSV.value * 1.4) : 0,
  }));

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    const { width, x, y } = event.nativeEvent.layout;
    if (width > 0 && Math.abs(width - viewportWidth) > 1) {
      setViewportWidth(width);
    }
    if (
      Math.abs(x - scrollWrapLayout.x) > 1 ||
      Math.abs(y - scrollWrapLayout.y) > 1
    ) {
      setScrollWrapLayout({ x, y });
    }
  };

  const posicionOrigenVisual = draggingIndex >= 0 ? draggingIndex + 1 : 0;
  const posicionDestinoVisual = (dragTarget ?? draggingIndex) + 1;
  const cambioPosicion =
    draggingIndex >= 0 && dragTarget !== null && dragTarget !== draggingIndex;

  return (
    <View style={[styles.outerContainer, style]}>
      {Boolean(draggingId) && (
        <Animated.View
          entering={FadeInDown.duration(140)}
          exiting={FadeOutUp.duration(120)}
          style={styles.dragStatusRow}
        >
          <View style={[styles.dragDot, cambioPosicion && styles.dragDotMoved]} />
          <Text style={styles.dragStatusName} numberOfLines={1}>
            {nombreArrastradoLimpio}
          </Text>
          <View
            style={[
              styles.dragMovePill,
              cambioPosicion && styles.dragMovePillActive,
            ]}
          >
            <Text
              style={[
                styles.dragMovePillText,
                cambioPosicion && styles.dragMovePillTextActive,
              ]}
            >
              {cambioPosicion
                ? `#${posicionOrigenVisual} → #${posicionDestinoVisual}`
                : `Posición #${posicionDestinoVisual}`}
            </Text>
          </View>
        </Animated.View>
      )}

      <View style={styles.filmstripRow}>
        {total > 1 && (
          <Pressable
            onPress={() => irA(safeIndex - 1)}
            disabled={Boolean(draggingId) || safeIndex <= 0}
            style={({ pressed }) => [
              styles.navArrowButton,
              (Boolean(draggingId) || safeIndex <= 0) && styles.navArrowDisabled,
              pressed && safeIndex > 0 && !draggingId && { opacity: 0.65 },
            ]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{
              disabled: Boolean(draggingId) || safeIndex <= 0,
            }}
            accessibilityLabel="Ejercicio anterior"
          >
            <Ionicons name="chevron-back" size={13} color={noir.platinum} />
          </Pressable>
        )}

        <GestureDetector
          gesture={gestoArrastre}
          userSelect="none"
          enableContextMenu={false}
          touchAction={puedeReordenar ? 'pan-x' : 'auto'}
        >
          <View
            ref={scrollWrapDomRef}
            style={styles.scrollWrap}
            onLayout={handleViewportLayout}
          >
            {total === 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.emptyText}>Sin ejercicios</Text>
                {onAddEjercicio && (
                  <BotonAnadirEjercicio onPress={onAddEjercicio} height={cardHeight} />
                )}
              </View>
            ) : (
              <ScrollView
                ref={scrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                bounces={false}
                scrollEnabled={!draggingId}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                contentContainerStyle={styles.scrollContent}
              >
                {/* Indicador luminoso animado del hueco destino */}
                {ejercicioArrastrado && dragOrigin && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.dropPlaceholder,
                      {
                        left: CARD_PADDING,
                        top: CARD_PADDING,
                        width: dragOrigin.width,
                        height: cardHeight,
                      },
                      estiloSlot,
                    ]}
                  >
                    <Text style={styles.dropPlaceholderText}>
                      #{String(posicionDestinoVisual).padStart(2, '0')}
                    </Text>
                  </Animated.View>
                )}

                {ejercicios.map((ejercicio, index) => (
                  <CarouselEjercicioCard
                    key={ejercicio.id || `${ejercicio.nombre}-${index}`}
                    item={ejercicio}
                    index={index}
                    total={total}
                    activo={index === safeIndex}
                    width={cardWidthFor(index)}
                    height={cardHeight}
                    onPress={() => irA(index)}
                    onMover={(destino) => moverConAccesibilidad(index, destino)}
                    deshabilitado={deshabilitado}
                    puedeReordenar={puedeReordenar}
                    dragActiveSV={dragActiveSV}
                    dragFromSV={dragFromSV}
                    dragToSV={dragToSV}
                    dragShiftWidthSV={dragShiftWidthSV}
                    arrastrando={Boolean(draggingId)}
                    oculto={draggingId === ejercicio.id}
                  />
                ))}

                {onAddEjercicio && (
                  <BotonAnadirEjercicio
                    onPress={onAddEjercicio}
                    dimmed={Boolean(draggingId)}
                    height={cardHeight}
                  />
                )}
              </ScrollView>
            )}

            {/* Destello suave en los bordes durante el auto-scroll */}
            <Animated.View
              pointerEvents="none"
              style={[styles.edgeGlowLeft, estiloGlowIzq]}
            >
              <LinearGradient
                colors={['rgba(92, 200, 255, 0.28)', 'rgba(92, 200, 255, 0)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={[styles.edgeGlowRight, estiloGlowDer]}
            >
              <LinearGradient
                colors={['rgba(92, 200, 255, 0)', 'rgba(92, 200, 255, 0.28)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </View>
        </GestureDetector>

        {total > 1 && (
          <Pressable
            onPress={() => irA(safeIndex + 1)}
            disabled={Boolean(draggingId) || safeIndex >= total - 1}
            style={({ pressed }) => [
              styles.navArrowButton,
              (Boolean(draggingId) || safeIndex >= total - 1) &&
                styles.navArrowDisabled,
              pressed &&
                safeIndex < total - 1 &&
                !draggingId && { opacity: 0.65 },
            ]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{
              disabled: Boolean(draggingId) || safeIndex >= total - 1,
            }}
            accessibilityLabel="Ejercicio siguiente"
          >
            <Ionicons name="chevron-forward" size={13} color={noir.platinum} />
          </Pressable>
        )}

        {puedeReordenar && Boolean(onAbrirReordenarLista) && (
          <Pressable
            onPress={() => {
              vibrarBoton(10);
              onAbrirReordenarLista?.();
            }}
            disabled={Boolean(draggingId)}
            style={({ pressed }) => [
              styles.reorderListBtn,
              Boolean(draggingId) && styles.navArrowDisabled,
              pressed && !draggingId && { opacity: 0.72, transform: [{ scale: 0.94 }] },
            ]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Reordenar lista de ejercicios"
          >
            <Ionicons name="swap-vertical-outline" size={14} color={noir.info} />
          </Pressable>
        )}

        {/* Clon flotante fuera del ScrollView para elevarse con sombra e inclinación */}
        {ejercicioArrastrado && dragOrigin && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.dragClone,
              {
                left: dragOrigin.left,
                top: scrollWrapLayout.y + CARD_PADDING,
                width: dragOrigin.width,
                height: cardHeight,
              },
              estiloClone,
            ]}
          >
            <CarouselEjercicioContenido
              item={ejercicioArrastrado}
              activo={draggingIndex === safeIndex}
              width={dragOrigin.width}
              height={cardHeight}
              dragging
              mostrarGrip
            />
            <View
              style={[
                styles.cloneIndexBadge,
                cambioPosicion && styles.cloneIndexBadgeMoved,
              ]}
            >
              <Text
                style={[
                  styles.cloneIndexBadgeText,
                  cambioPosicion && styles.cloneIndexBadgeTextMoved,
                ]}
              >
                #{posicionDestinoVisual}
              </Text>
            </View>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

interface CardProps {
  item: EjercicioCarruselItem;
  index: number;
  total: number;
  activo: boolean;
  width: number;
  height: number;
  onPress: () => void;
  onMover: (destino: number) => void;
  deshabilitado: boolean;
  puedeReordenar: boolean;
  dragActiveSV: SharedValue<boolean>;
  dragFromSV: SharedValue<number>;
  dragToSV: SharedValue<number>;
  dragShiftWidthSV: SharedValue<number>;
  arrastrando: boolean;
  oculto: boolean;
}

const CarouselEjercicioCard = memo(function CarouselEjercicioCard({
  item,
  index,
  total,
  activo,
  width,
  height,
  onPress,
  onMover,
  deshabilitado,
  puedeReordenar,
  dragActiveSV,
  dragFromSV,
  dragToSV,
  dragShiftWidthSV,
  arrastrando,
  oculto,
}: CardProps) {
  const escalaActiva = useSharedValue(activo ? 1 : 0.97);
  const pulsoCompletado = useSharedValue(1);
  const estabaCompletadoRef = useRef(item.completado);

  useEffect(() => {
    escalaActiva.value = withSpring(activo ? 1 : 0.97, {
      damping: 18,
      stiffness: 240,
      mass: 0.6,
    });
  }, [activo, escalaActiva]);

  useEffect(() => {
    if (item.completado && !estabaCompletadoRef.current) {
      pulsoCompletado.value = withSequence(
        withTiming(1.06, { duration: 130 }),
        withTiming(1, { duration: 180 })
      );
    }
    estabaCompletadoRef.current = item.completado;
  }, [item.completado, pulsoCompletado]);

  // Desplazamiento 100% en hilo UI + atenuación de vecinas durante el arrastre.
  const estiloAnimado = useAnimatedStyle(() => {
    let shift = 0;
    const isDragging = dragActiveSV.value;
    const from = dragFromSV.value;
    const to = dragToSV.value;
    const step = dragShiftWidthSV.value;

    if (isDragging && from >= 0 && to >= 0 && from !== to) {
      if (to > from && index > from && index <= to) {
        shift = -step;
      } else if (to < from && index >= to && index < from) {
        shift = step;
      }
    }

    const baseScale = isDragging && from !== index ? 0.965 : escalaActiva.value;
    return {
      opacity: withTiming(isDragging && from !== index ? 0.8 : 1, {
        duration: 120,
      }),
      transform: [
        {
          translateX: isDragging
            ? withSpring(shift, SPRING_SHIFT)
            : 0,
        },
        {
          scale: withSpring(baseScale * pulsoCompletado.value, {
            damping: 20,
            stiffness: 280,
            mass: 0.55,
          }),
        },
      ],
    };
  }, [index]);

  const accionesAccesibles =
    !deshabilitado && total > 1
      ? [
          ...(index > 0
            ? [{ name: 'moverIzquierda', label: 'Mover a la izquierda' }]
            : []),
          ...(index < total - 1
            ? [{ name: 'moverDerecha', label: 'Mover a la derecha' }]
            : []),
        ]
      : undefined;

  return (
    <Animated.View style={[estiloAnimado, oculto && styles.cardOculta]}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          pressed && !arrastrando && { opacity: 0.9, transform: [{ scale: 0.985 }] },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: activo }}
        accessibilityLabel={`${item.nombre}. ${item.seriesCompletadas} de ${item.totalSeries} series completadas`}
        accessibilityHint={
          accionesAccesibles
            ? 'Mantén pulsado para arrastrar y cambiar el orden'
            : undefined
        }
        accessibilityActions={accionesAccesibles}
        onAccessibilityAction={(event) => {
          const accion = event.nativeEvent.actionName;
          if (accion === 'moverIzquierda') onMover(index - 1);
          else if (accion === 'moverDerecha') onMover(index + 1);
        }}
      >
        <CarouselEjercicioContenido
          item={item}
          activo={activo}
          width={width}
          height={height}
          mostrarGrip={puedeReordenar}
        />
      </Pressable>
    </Animated.View>
  );
});

interface CardContentProps {
  item: EjercicioCarruselItem;
  activo: boolean;
  width: number;
  height: number;
  dragging?: boolean;
  mostrarGrip?: boolean;
}

function CarouselEjercicioContenido({
  item,
  activo,
  width,
  height,
  dragging = false,
  mostrarGrip = false,
}: CardContentProps) {
  const nombreVisible =
    parsearEjercicioInfo({ nombre: item.nombre }).nombreLimpio || item.nombre;
  const gifInfo = obtenerGifEjercicio(nombreVisible);
  const completado =
    item.completado ||
    (item.totalSeries > 0 && item.seriesCompletadas >= item.totalSeries);
  const progreso =
    item.totalSeries > 0
      ? Math.min(100, Math.round((item.seriesCompletadas / item.totalSeries) * 100))
      : 0;

  return (
    <View
      style={[
        styles.card,
        { width, height },
        activo ? styles.cardActive : styles.cardInactive,
        completado && !activo && styles.cardDoneIdle,
        dragging && styles.cardDragging,
        WEB_NO_CALLOUT_STYLE,
      ]}
    >
      {activo && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(20, 184, 166, 0.22)', 'rgba(13, 20, 31, 0.96)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 12 }]}
        />
      )}

      {mostrarGrip && (
        <View style={styles.gripColumn} pointerEvents="none">
          <View style={[styles.gripDot, dragging && styles.gripDotActive]} />
          <View style={[styles.gripDot, dragging && styles.gripDotActive]} />
          <View style={[styles.gripDot, dragging && styles.gripDotActive]} />
        </View>
      )}

      <View
        style={[
          styles.thumb,
          activo && styles.thumbActive,
          completado && styles.thumbDone,
        ]}
      >
        <EjercicioGif
          uri={gifInfo.gifUrl}
          style={styles.thumbImage}
          contentFit="contain"
          animated={activo && !dragging}
          paused={!activo || dragging}
        />
        {completado && (
          <View style={styles.thumbDoneBadge}>
            <Ionicons name="checkmark" size={8} color="#04120B" />
          </View>
        )}
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          {Boolean(item.superserieEtiqueta) && (
            <View style={styles.superserieTag}>
              <Ionicons name="link-outline" size={7} color={noir.champagne} />
              <Text style={styles.superserieTagText}>{item.superserieEtiqueta}</Text>
            </View>
          )}
          <Text
            numberOfLines={activo ? 2 : 1}
            selectable={false}
            style={[
              styles.cardName,
              activo ? styles.cardNameActive : styles.cardNameInactive,
              { flex: 1 },
            ]}
          >
            {nombreVisible}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <View style={[styles.cardTrack, activo && styles.cardTrackActive]}>
            <LinearGradient
              colors={
                completado
                  ? ['#2DD4BF', noir.mint]
                  : activo
                  ? [noir.info, '#2DD4BF']
                  : ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.65)']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.cardFill, { width: `${progreso}%` }]}
            />
          </View>
          <Text
            style={[
              styles.statusText,
              activo && styles.statusTextActive,
              completado && styles.statusTextDone,
            ]}
          >
            {item.seriesCompletadas}/{item.totalSeries}
          </Text>
        </View>
      </View>
    </View>
  );
}

function BotonAnadirEjercicio({
  onPress,
  dimmed = false,
  height,
}: {
  onPress: () => void;
  dimmed?: boolean;
  height: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={dimmed}
      style={({ pressed }) => [
        styles.addExercise,
        { height },
        dimmed && { opacity: 0.35 },
        pressed && !dimmed && { opacity: 0.7 },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Añadir ejercicio"
    >
      <Ionicons name="add" size={16} color={noir.info} />
      <Text style={styles.addExerciseText}>Añadir</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    backgroundColor: 'rgba(10, 13, 20, 0.86)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 4,
  },
  dragStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(92, 200, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.16)',
  },
  dragDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: noir.info,
  },
  dragDotMoved: {
    backgroundColor: noir.mint,
  },
  dragStatusName: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 9.5,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
    flex: 1,
  },
  dragMovePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(92, 200, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.34)',
  },
  dragMovePillActive: {
    backgroundColor: 'rgba(63, 242, 176, 0.14)',
    borderColor: 'rgba(63, 242, 176, 0.42)',
  },
  dragMovePillText: {
    color: noir.info,
    fontFamily: fuentes.black,
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },
  dragMovePillTextActive: {
    color: noir.mint,
  },
  filmstripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  navArrowButton: {
    width: 22,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
    zIndex: 2,
  },
  reorderListBtn: {
    width: 28,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(92, 200, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.26)',
    zIndex: 2,
  },
  navArrowDisabled: {
    opacity: 0.2,
  },
  scrollWrap: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  scrollContent: {
    alignItems: 'center',
    gap: CARD_GAP,
    paddingHorizontal: CARD_PADDING,
    paddingVertical: CARD_PADDING,
    position: 'relative',
  },
  dropPlaceholder: {
    position: 'absolute',
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(92, 200, 255, 0.58)',
    backgroundColor: 'rgba(92, 200, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  dropPlaceholderText: {
    color: 'rgba(92, 200, 255, 0.78)',
    fontFamily: fuentes.black,
    fontSize: 12,
    letterSpacing: 0.8,
    fontVariant: ['tabular-nums'],
  },
  edgeGlowLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 30,
    zIndex: 10,
  },
  edgeGlowRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 30,
    zIndex: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  cardInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderColor: 'rgba(255, 255, 255, 0.075)',
  },
  cardDoneIdle: {
    borderColor: 'rgba(63, 242, 176, 0.25)',
    backgroundColor: 'rgba(63, 242, 176, 0.04)',
  },
  cardActive: {
    backgroundColor: '#0C131E',
    borderColor: 'rgba(45, 212, 191, 0.72)',
    shadowColor: '#2DD4BF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 5,
  },
  cardDragging: {
    borderColor: noir.info,
    borderWidth: 1.5,
    backgroundColor: '#0E1A2A',
  },
  cardOculta: {
    opacity: 0,
  },
  dragClone: {
    position: 'absolute',
    zIndex: 40,
    borderRadius: 12,
    shadowColor: '#5CC8FF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
    elevation: 20,
  },
  cloneIndexBadge: {
    position: 'absolute',
    top: -7,
    right: -5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: noir.info,
    borderWidth: 1,
    borderColor: '#09121C',
  },
  cloneIndexBadgeMoved: {
    backgroundColor: noir.mint,
  },
  cloneIndexBadgeText: {
    color: '#06121C',
    fontFamily: fuentes.black,
    fontSize: 8,
    fontVariant: ['tabular-nums'],
  },
  cloneIndexBadgeTextMoved: {
    color: '#04120B',
  },
  gripColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
    paddingRight: 0.5,
  },
  gripDot: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  gripDotActive: {
    backgroundColor: noir.info,
  },
  thumb: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#05070B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  thumbActive: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderColor: 'rgba(45, 212, 191, 0.42)',
  },
  thumbDone: {
    borderColor: 'rgba(63, 242, 176, 0.48)',
  },
  thumbImage: {
    width: '92%',
    height: '92%',
  },
  thumbDoneBadge: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: noir.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    justifyContent: 'space-between',
    paddingVertical: 1,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  superserieTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1.5,
    paddingHorizontal: 3,
    paddingVertical: 0.5,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 209, 102, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.36)',
  },
  superserieTagText: {
    color: noir.champagne,
    fontFamily: fuentes.black,
    fontSize: 6.5,
  },
  cardName: {
    fontFamily: fuentes.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.15,
  },
  cardNameActive: {
    color: '#F8FAFC',
    fontSize: 8.5,
    lineHeight: 10.5,
  },
  cardNameInactive: {
    color: 'rgba(255, 255, 255, 0.62)',
    fontSize: 8,
    lineHeight: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  cardTrack: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  cardTrackActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  cardFill: {
    height: '100%',
    borderRadius: 999,
  },
  statusText: {
    color: 'rgba(255, 255, 255, 0.42)',
    fontFamily: fuentes.bold,
    fontSize: 7.5,
    fontVariant: ['tabular-nums'],
  },
  statusTextActive: {
    color: '#A8FFE0',
  },
  statusTextDone: {
    color: noir.mint,
  },
  addExercise: {
    width: ADD_BUTTON_WIDTH,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(92, 200, 255, 0.34)',
    backgroundColor: 'rgba(92, 200, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  addExerciseText: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 8,
    textAlign: 'center',
  },
  emptyText: {
    color: noir.muted2,
    fontFamily: fuentes.medium,
    fontSize: 10,
    paddingVertical: 14,
    textAlign: 'center',
  },
});
