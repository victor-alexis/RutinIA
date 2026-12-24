/* eslint-disable react-hooks/immutability */
import {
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { fuentes, noir } from '../../constantes/colores';
import { vibrarBoton } from '../../utilidades/hapticos';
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
const LONG_PRESS_MS = 270;
const DRAG_SCALE = 1.05;
const SNAP_MS = 180;
const AUTO_SCROLL_INTERVAL_MS = 36;
const AUTO_SCROLL_STEP = 14;
const EDGE_THRESHOLD = 28;
const SHIFT_MS = 150;
const SLOT_HYSTERESIS = 6;

const WEB_NO_CALLOUT_STYLE: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      } as unknown as ViewStyle)
    : undefined;

/**
 * Índice de la tarjeta que contiene una coordenada horizontal del contenido.
 * Si cae fuera de las tarjetas (por ejemplo sobre el botón `+ Añadir`),
 * devuelve `-1` para no iniciar un arrastre accidental.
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
 * Calcula la posición de destino comparando el borde izquierdo actual de la
 * tarjeta arrastrada con la posición exacta de cada hueco válido (`slotLeft`).
 * Maneja de forma simétrica tarjetas activas más anchas e inactivas más estrechas.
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
 * Filmstrip horizontal de ejercicios con soporte para reordenar arrastrando
 * y soltando.
 *
 * Manteniendo pulsada cualquier tarjeta (~270 ms) entra en modo arrastre: la
 * tarjeta se eleva y sigue al dedo, las demás se apartan suavemente y la tira
 * hace auto-scroll al acercarse a los bordes.
 */
export default function CarruselEjerciciosEncabezado({
  ejercicios,
  activoIndex,
  onSelectEjercicio,
  onReordenar,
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
  const [reordenPendiente, setReordenPendiente] = useState<{
    from: number;
    to: number;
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

  useEffect(() => {
    if (!reordenPendiente) return;
    const { from, to } = reordenPendiente;
    const timeout = setTimeout(() => {
      setDraggingId(null);
      setDragTarget(null);
      setDragOrigin(null);
      setReordenPendiente(null);
      onReordenar?.(from, to);
    }, 0);
    return () => clearTimeout(timeout);
  }, [onReordenar, reordenPendiente]);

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

  // Offsets acumulados dentro del ScrollView (sin incluir CARD_PADDING).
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
    tarjetasTotalWidth + (onAddEjercicio && total > 0 ? CARD_GAP + ADD_BUTTON_WIDTH : 0);

  const draggingIndex = useMemo(() => {
    if (!draggingId) return -1;
    return ejercicios.findIndex((item) => item.id === draggingId);
  }, [draggingId, ejercicios]);

  const anchoDesplazamiento =
    draggingIndex >= 0 ? (widths[draggingIndex] ?? 0) + CARD_GAP : 0;

  const ejercicioArrastrado =
    draggingIndex >= 0 ? ejercicios[draggingIndex] : null;

  // ── Shared values con el hilo UI ──────────────────────────────────────────
  const dragScreenX = useSharedValue(0);
  const dragActiveSV = useSharedValue(false);
  const dragFromSV = useSharedValue(-1);
  const dragToSV = useSharedValue(-1);
  const dragOffsetInicioSV = useSharedValue(0);
  const lastTranslationSV = useSharedValue(0);
  const scrollOffsetSV = useSharedValue(0);
  const edgeDirSV = useSharedValue(0);
  const offsetsSV = useSharedValue<number[]>([]);
  const widthsSV = useSharedValue<number[]>([]);
  const idsSV = useSharedValue<string[]>([]);
  const scrollWrapXSV = useSharedValue(0);
  const viewportSV = useSharedValue(0);

  useEffect(() => {
    offsetsSV.value = offsets;
    widthsSV.value = widths;
    idsSV.value = ejercicios.map((item) => item.id);
    scrollWrapXSV.value = scrollWrapLayout.x;
  }, [
    ejercicios,
    idsSV,
    offsets,
    offsetsSV,
    scrollWrapLayout.x,
    scrollWrapXSV,
    widths,
    widthsSV,
  ]);

  useEffect(() => {
    viewportSV.value = viewportWidth;
  }, [viewportSV, viewportWidth]);

  // Centra la tarjeta activa al cambiar de ejercicio o tamaño de lista,
  // evitando saltos bruscos si únicamente se reordenó otra tarjeta.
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
      vibrarBoton(18);
    },
    []
  );

  const finalizarEstado = useCallback((from: number, to: number) => {
    setSuppressPressUntil(Date.now() + 450);
    if (from !== to) {
      setReordenPendiente({ from, to });
    } else {
      setDraggingId(null);
      setDragTarget(null);
      setDragOrigin(null);
    }
  }, []);

  const cancelarEstado = useCallback(() => {
    setSuppressPressUntil(Date.now() + 450);
    setDraggingId(null);
    setDragTarget(null);
    setDragOrigin(null);
  }, []);

  const puedeReordenar =
    !deshabilitado && total > 1 && Boolean(onReordenar);

  // ── Gesto de arrastre ─────────────────────────────────────────────────────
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

          const left =
            scrollWrapXSV.value +
            CARD_PADDING +
            offsetsSV.value[from] -
            offset;
          const width = widthsSV.value[from];

          dragFromSV.value = from;
          dragToSV.value = from;
          dragActiveSV.value = true;
          dragScreenX.value = 0;
          lastTranslationSV.value = 0;
          dragOffsetInicioSV.value = offset;
          edgeDirSV.value = 0;
          scheduleOnRN(activarArrastre, id, from, left, width);
        })
        .onUpdate((event) => {
          if (!dragActiveSV.value || dragFromSV.value < 0) return;
          const from = dragFromSV.value;
          const desplazamientoScroll =
            scrollOffsetSV.value - dragOffsetInicioSV.value;
          const dx = event.translationX + desplazamientoScroll;

          dragScreenX.value = event.translationX;
          lastTranslationSV.value = event.translationX;

          const destino = calcularIndiceDestino(
            from,
            dx,
            dragToSV.value,
            offsetsSV.value,
            widthsSV.value
          );
          if (destino !== dragToSV.value) {
            dragToSV.value = destino;
            scheduleOnRN(setDragTarget, destino);
          }

          const izquierda =
            offsetsSV.value[from] -
            dragOffsetInicioSV.value +
            event.translationX;
          const derecha = izquierda + widthsSV.value[from];
          edgeDirSV.value =
            izquierda < EDGE_THRESHOLD
              ? -1
              : derecha > viewportSV.value - EDGE_THRESHOLD
              ? 1
              : 0;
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

          edgeDirSV.value = 0;

          if (Math.abs(targetScreenX - dragScreenX.value) < 0.5) {
            dragActiveSV.value = false;
            dragFromSV.value = -1;
            dragToSV.value = -1;
            scheduleOnRN(finalizarEstado, from, to);
            return;
          }

          dragScreenX.value = withTiming(
            targetScreenX,
            { duration: SNAP_MS, easing: Easing.out(Easing.cubic) },
            (terminado) => {
              dragActiveSV.value = false;
              dragFromSV.value = -1;
              dragToSV.value = -1;
              edgeDirSV.value = 0;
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
          const estabaActivo = dragActiveSV.value;
          dragActiveSV.value = false;
          dragFromSV.value = -1;
          dragToSV.value = -1;
          edgeDirSV.value = 0;
          if (estabaActivo) {
            scheduleOnRN(cancelarEstado);
          }
        }),
    [
      activarArrastre,
      cancelarEstado,
      dragActiveSV,
      dragFromSV,
      dragOffsetInicioSV,
      dragScreenX,
      dragToSV,
      edgeDirSV,
      finalizarEstado,
      idsSV,
      lastTranslationSV,
      offsetsSV,
      puedeReordenar,
      scrollOffsetSV,
      scrollWrapXSV,
      viewportSV,
      widthsSV,
    ]
  );

  // Mantiene el destino actualizado si el auto-scroll desplaza el carrusel
  // aunque el usuario mantenga el dedo quieto cerca de un borde.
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
      setDragTarget(destino);
    }
  };

  // Auto-scroll continuo mientras la tarjeta arrastrada se acerca a un borde.
  useEffect(() => {
    if (!draggingId) return;
    const interval = setInterval(() => {
      const dir = edgeDirSV.value;
      if (!dir) return;

      const maxBase = Math.max(0, tarjetasTotalWidth - viewportWidth);
      const maxScroll = Math.max(maxBase, scrollOffsetRef.current);
      const actual = scrollOffsetRef.current;
      const siguiente = Math.min(
        dir > 0 ? maxBase : maxScroll,
        Math.max(0, actual + dir * AUTO_SCROLL_STEP)
      );
      if (Math.abs(siguiente - actual) > 0.5) {
        scrollRef.current?.scrollTo({ x: siguiente, animated: false });
      }
    }, AUTO_SCROLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [contenidoTotal, draggingId, edgeDirSV, tarjetasTotalWidth, viewportWidth]);

  const irA = (index: number) => {
    if (Date.now() < suppressPressUntil) return;
    if (draggingId) return;
    if (index < 0 || index >= total || index === safeIndex) return;
    vibrarBoton();
    onSelectEjercicio(index);
  };

  const moverConAccesibilidad = useCallback(
    (desde: number, hasta: number) => {
      if (deshabilitado || desde === hasta) return;
      if (hasta < 0 || hasta >= total) return;
      vibrarBoton();
      onReordenar?.(desde, hasta);
    },
    [deshabilitado, onReordenar, total]
  );

  const estiloClone = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragScreenX.value },
      { scale: DRAG_SCALE },
    ],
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

  const posicionDestinoVisual = (dragTarget ?? draggingIndex) + 1;

  return (
    <View style={[styles.outerContainer, style]}>
      {Boolean(draggingId) && (
        <View style={styles.dragStatusRow}>
          <View style={styles.dragDot} />
          <Text style={styles.dragStatusText} numberOfLines={1}>
            Reordenando · posición {posicionDestinoVisual} de {total} · suelta para fijar
          </Text>
        </View>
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
                {onAddEjercicio && <BotonAnadirEjercicio onPress={onAddEjercicio} height={cardHeight} />}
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
                {ejercicios.map((ejercicio, index) => {
                  let desplazamiento = 0;
                  if (
                    draggingIndex >= 0 &&
                    dragTarget !== null &&
                    dragTarget !== draggingIndex
                  ) {
                    if (
                      dragTarget > draggingIndex &&
                      index > draggingIndex &&
                      index <= dragTarget
                    ) {
                      desplazamiento = -anchoDesplazamiento;
                    } else if (
                      dragTarget < draggingIndex &&
                      index >= dragTarget &&
                      index < draggingIndex
                    ) {
                      desplazamiento = anchoDesplazamiento;
                    }
                  }

                  return (
                    <CarouselEjercicioCard
                      key={ejercicio.id || `${ejercicio.nombre}-${index}`}
                      item={ejercicio}
                      index={index}
                      total={total}
                      activo={index === safeIndex}
                      width={cardWidthFor(index)}
                      height={cardHeight}
                      onPress={() => irA(index)}
                      onMover={(destino) =>
                        moverConAccesibilidad(index, destino)
                      }
                      deshabilitado={deshabilitado}
                      desplazamiento={desplazamiento}
                      arrastrando={Boolean(draggingId)}
                      oculto={draggingId === ejercicio.id}
                    />
                  );
                })}
                {onAddEjercicio && (
                  <BotonAnadirEjercicio
                    onPress={onAddEjercicio}
                    dimmed={Boolean(draggingId)}
                    height={cardHeight}
                  />
                )}
              </ScrollView>
            )}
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

        {/* Clon flotante fuera del ScrollView para elevarse con sombra sin recorte */}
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
            />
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
  desplazamiento: number;
  arrastrando: boolean;
  oculto: boolean;
}

function CarouselEjercicioCard({
  item,
  index,
  total,
  activo,
  width,
  height,
  onPress,
  onMover,
  deshabilitado,
  desplazamiento,
  arrastrando,
  oculto,
}: CardProps) {
  const desplazamientoAnimado = useSharedValue(0);
  const escalaActiva = useSharedValue(activo ? 1 : 0.97);
  const pulsoCompletado = useSharedValue(1);
  const estabaCompletadoRef = useRef(item.completado);

  useLayoutEffect(() => {
    if (!arrastrando) {
      desplazamientoAnimado.value = 0;
      return;
    }
    desplazamientoAnimado.value = withTiming(desplazamiento, {
      duration: SHIFT_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [arrastrando, desplazamiento, desplazamientoAnimado]);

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

  const estiloAnimado = useAnimatedStyle(() => ({
    transform: [
      { translateX: desplazamientoAnimado.value },
      { scale: escalaActiva.value * pulsoCompletado.value },
    ],
  }));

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
        />
      </Pressable>
    </Animated.View>
  );
}

interface CardContentProps {
  item: EjercicioCarruselItem;
  activo: boolean;
  width: number;
  height: number;
  dragging?: boolean;
}

function CarouselEjercicioContenido({
  item,
  activo,
  width,
  height,
  dragging = false,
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
            style={[styles.cardName, activo ? styles.cardNameActive : styles.cardNameInactive, { flex: 1 }]}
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
    paddingBottom: 2,
  },
  dragDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: noir.info,
  },
  dragStatusText: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 9,
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    flex: 1,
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
  navArrowDisabled: {
    opacity: 0.2,
  },
  scrollWrap: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  scrollContent: {
    alignItems: 'center',
    gap: CARD_GAP,
    paddingHorizontal: CARD_PADDING,
    paddingVertical: CARD_PADDING,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 7,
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
  },
  cardOculta: {
    opacity: 0,
  },
  dragClone: {
    position: 'absolute',
    zIndex: 40,
    borderRadius: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 16,
  },
  thumb: {
    width: 32,
    height: 32,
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
    width: 36,
    height: 36,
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
