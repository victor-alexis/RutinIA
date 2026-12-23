import { styles } from './EjecutarEntrenamientoModal.estilos';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Keyboard, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colores, fuentes, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import FondoPantalla from '../comunes/FondoPantalla';
import { BotonMetalLiquido } from '../efectos/BotonMetalLiquido';
import CarruselEjerciciosEncabezado from './CarruselEjerciciosEncabezado';
import HeroEjercicioActivo from './HeroEjercicioActivo';
import TablaSeriesFocus from './TablaSeriesFocus';
import HistorialEjercicioModal from './HistorialEjercicioModal';
import ResumenEntrenamientoModal from './ResumenEntrenamientoModal';
import type { EdicionResumen, EjercicioResumen } from './ResumenEntrenamientoModal';
import SelectorBibliotecaModal from '../biblioteca/SelectorBibliotecaModal';
import TecladoEntrenamientoInteligente, { CampoEntrenamiento } from './TecladoEntrenamientoInteligente';
import ConfiguracionCargaEjercicioModal from './ConfiguracionCargaEjercicioModal';
import {
  actualizarEjecucionEjercicio,
  actualizarEstadoRegistro,
  actualizarOrdenEjerciciosRegistro,
  guardarNotaSesion,
  sincronizarNotasEjercicios,
  obtenerHistorialPrevioRutina,
  obtenerHistorialPrevioEjercicio,
  obtenerHistorialEjercicio,
  normalizarNombreEjercicio,
  eliminarEjerciciosObsoletos,
  crearEjercicioRegistroSesion,
} from '../../servicios/registros';
import type { SesionHistorialEjercicio } from '../../servicios/registros';
import {
  actualizarModalidadEjercicioEnRutina,
  agregarEjercicioARutina,
  guardarOrdenEnRutina,
  reemplazarEjercicioEnRutina,
} from '../../servicios/rutinas';
import { emitirCambioDatos } from '../../utilidades/sincronizacion';
import { admiteAvisoEntrenamiento, enviarAvisoEntrenamiento } from '../../utilidades/avisoEntrenamiento';
import { seguro, mostrarMensaje } from '../../utilidades/errores';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { ordenarPorOrdenSesion, reordenarEjercicios } from '../../utilidades/reordenar';
import {
  parsearNotaEjercicio,
  parsearNotasSesion,
} from '../../utilidades/notasSesion';
import { nombreDia } from '../../utilidades/fechas';
import { Registro, CargaSerie, TipoCarga, TipoSerieRegistro, ModoTiempoCardio, ModoMetricaCardio } from '../../tipos';
import {
  esEjercicioCardio, intensidadANivelNumerico, parsearNumeroCardio,
  parsearTiempoAMinutos, resolverMedidasCardio, formatearNumeroCardio,
} from '../../utilidades/cardio';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { calcularKgSugeridoDrop } from '../../constantes/entrenamiento';
import { leerPreferenciasCarga, guardarPreferenciaCarga, normalizarPreferenciaCarga, PREFERENCIA_CARGA_POR_DEFECTO, normalizarNombreParaPreferencia, calcularKgDesdeCarga, convertirCargaAModo, formatearPreviaSerie, inferirTipoCargaDesdeSeries, recalcularPesoDeCarga } from '../../utilidades/cargasEjercicio';
import {
  EstadoTimer,
  obtenerOIniciarTimer,
  alternarPausaTimer,
  calcularSegundosTranscurridos,
  formatearTiempo,
} from '../../utilidades/temporizador';
import {
  guardarBorradorSesion,
  obtenerBorradorSesion,
  limpiarSesionActiva,
  emitirCambioSesionActiva,
} from '../../utilidades/sesionActiva';
export type FocusTeclado = {
  ejIdx: number;
  sIdx: number;
  campo: CampoEntrenamiento;
  dropIdx?: number;
} | null;
type Props = {
  visible: boolean;
  registro: Registro | null;
  fecha: Date | null;
  onClose: () => void;
  onGuardado: () => void;
  /** Si true, salta el lobby directamente al workout (usado al reanudar sesión guardada) */
  modoReanudar?: boolean;
  /** Si true, entra directamente en modo visualización de resumen (solo lectura) sin iniciar cronómetro ni alterar la sesión */
  modoResumen?: boolean;
};
export type DropItemEjecucion = {
  orden: number;
  kg: string;
  reps: string;
  rir?: string;
};
export type SerieEjecucion = {
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
  id: string;
  peso: string;
  reps: string;
  pesoI?: string;
  repsI?: string;
  repsMin?: number;
  repsMax?: number;
  carga?: CargaSerie;
  cargaI?: CargaSerie;
  pesoKgD?: number | null;
  pesoKgI?: number | null;
  rir: string;
  nota: string;
  completado: boolean;
  repsParciales: number;
  tieneParciales: boolean;
  esDropset: boolean;
  esRestPause: boolean;
  drops: DropItemEjecucion[];
  tipo?: TipoSerieRegistro;
  estado?: 'normal' | 'fallo' | 'no_hecha';
};
export type EjercicioState = {
  esCardio?: boolean;
  modoTiempo?: ModoTiempoCardio;
  modoMetricaCardio?: ModoMetricaCardio;
  id: string;
  nombre: string;
  esUnilateral: boolean;
  series: SerieEjecucion[];
  sustituye_a_nombre?: string | null;
  sustituye_a_ejercicio_id?: string | null;
  sustitucion_alcance?: 'solo_hoy' | 'rutina' | null;
  notaEjercicio?: string;
  origenSesion?: 'rutina' | 'solo_hoy';
  ordenSesion?: number;
  modoKg?: TipoCarga;
  modoReps?: 'reps' | 'rango';
};
type SerieHistorica = {
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
  peso: string;
  reps: string;
  pesoI?: string;
  repsI?: string;
  repsMin?: number;
  repsMax?: number;
  rir: string;
  nota: string;
  repsParciales?: number;
  esDropset?: boolean;
  drops?: DropItemEjecucion[];
  carga?: CargaSerie;
  cargaI?: CargaSerie;
};
type HistoricoEjercicio = {
  fechaFormateada: string;
  series: SerieHistorica[];
};
type HistoricoMap = Record<string, HistoricoEjercicio>;
function claveHistorialEjercicio(nombre?: string | null): string {
  const limpio = parsearEjercicioInfo({ nombre: nombre || '' }).nombreLimpio;
  return normalizarNombreEjercicio(limpio) || (nombre || '').trim().toLowerCase();
}
function tieneDatosSerieHistorica(series: SerieHistorica[]): boolean {
  return series.some(
    (s) =>
      Boolean(s.peso) ||
      Boolean(s.pesoI) ||
      Boolean(s.reps) ||
      Boolean(s.repsI) ||
      Boolean(s.tiempoCardio || s.velocidad || s.distancia || s.ritmo || s.nivelCardio || s.intensidad) ||
      (s.carga?.tipo === 'placas' && (s.carga.placas || 0) > 0) ||
      (s.cargaI?.tipo === 'placas' && (s.cargaI.placas || 0) > 0)
  );
}
function construirHistoricoDesdeSesion(sesion: SesionHistorialEjercicio): HistoricoEjercicio {
  const dObj = new Date(sesion.fecha + 'T12:00:00');
  const fechaFormateada = `${nombreDia(dObj)} ${dObj.getDate()}`;
  const seriesFiltradas = sesion.series.some((s) => s.estado !== 'no_hecha')
    ? sesion.series.filter((s) => s.estado !== 'no_hecha')
    : sesion.series;
  return {
    fechaFormateada,
    series: seriesFiltradas.map((s) => ({
      tiempoCardio: s.tiempoCardio || '',
      velocidad: s.velocidad > 0 ? String(s.velocidad) : '',
      distancia: s.distancia > 0 ? String(s.distancia) : '',
      ritmo: s.ritmo || '',
      nivelCardio: s.nivelCardio > 0 ? String(s.nivelCardio) : '',
      intensidad: s.intensidad || '',
      peso: s.pesoD > 0 ? String(s.pesoD) : '',
      pesoI: s.pesoI > 0 ? String(s.pesoI) : '',
      reps: s.repsD > 0 ? String(s.repsD) : '',
      repsI: s.repsI > 0 ? String(s.repsI) : '',
      repsMin: s.repsMin ?? undefined,
      repsMax: s.repsMax ?? undefined,
      rir: s.rir != null ? String(s.rir) : '',
      nota: s.nota || '',
      repsParciales: s.repsParciales || 0,
      esDropset: Boolean(s.esDropset),
      drops: (s.drops || []).map((d) => ({
        orden: d.orden,
        kg: d.kg > 0 ? String(d.kg) : '',
        reps: d.reps > 0 ? String(d.reps) : '',
        rir: d.rir != null ? String(d.rir) : undefined,
      })),
      carga:
        s.carga ||
        (s.placasD > 0 ? { tipo: 'placas', placas: s.placasD } : undefined),
      cargaI:
        s.cargaI ||
        (s.placasI > 0 ? { tipo: 'placas', placas: s.placasI } : undefined),
    })),
  };
}
async function cargarHistoricoEjercicioIndividual(
  nombreEjercicio: string,
  fechaActual?: string,
  registroActualId?: string | null
): Promise<HistoricoEjercicio | null> {
  try {
    const sesiones = await obtenerHistorialEjercicio(nombreEjercicio, registroActualId);
    if (sesiones.length > 0) {
      return construirHistoricoDesdeSesion(sesiones[0]);
    }
  } catch {
    // Fallback al resumen simple si la consulta enriquecida falla
  }
  return obtenerHistorialPrevioEjercicio(nombreEjercicio, fechaActual);
}
function limitarIndiceEjercicio(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(0, Math.floor(index)), total - 1);
}
/**
 * Si un borrador antiguo no guardó el ejercicio activo, inferimos el más
 * probable: el que tiene progreso parcial, luego el primero incompleto.
 */
function inferirEjercicioActivo(ejercicios: EjercicioState[]): number {
  if (ejercicios.length === 0) return 0;
  const enProgreso = ejercicios.findIndex(
    (ej) => ej.series.some((s) => s.completado) && ej.series.some((s) => !s.completado)
  );
  if (enProgreso >= 0) return enProgreso;
  const primeroIncompleto = ejercicios.findIndex((ej) =>
    ej.series.some((s) => !s.completado)
  );
  if (primeroIncompleto >= 0) return primeroIncompleto;
  return ejercicios.length - 1;
}
function generarIdTemporal(): string {
  return `${Date.now()}.${Math.random().toString(36).slice(2, 9)}`;
}
function detectarCardio(nombre: string, explicito?: boolean): boolean {
  return esEjercicioCardio(nombre, obtenerGifEjercicio(nombre), explicito);
}

function campoMetricaCardio(modo?: ModoMetricaCardio): 'velocidad' | 'distancia' | 'ritmo' | 'nivelCardio' {
  return modo === 'nivel' ? 'nivelCardio' : modo || 'velocidad';
}

function inferirModoCardio(serie?: Pick<SerieEjecucion, 'velocidad' | 'distancia' | 'ritmo' | 'nivelCardio'>): ModoMetricaCardio {
  if (serie?.ritmo) return 'ritmo';
  if (serie?.distancia) return 'distancia';
  if (serie?.nivelCardio) return 'nivel';
  return 'velocidad';
}

function serializarSeries(ej: EjercicioState, ordenSesion: number): string {
  const esCardio = detectarCardio(ej.nombre, ej.esCardio);
  const esUni = !esCardio && Boolean(ej.esUnilateral);
  return JSON.stringify(ej.series.map((s) => {
    let cargaIMirrored = s.cargaI || null;
    if (
      esUni &&
      s.carga?.tipo === 'placas' &&
      (s.carga.placas || 0) > 0 &&
      (!cargaIMirrored || (cargaIMirrored.tipo === 'placas' && !cargaIMirrored.placas)) &&
      !s.pesoI
    ) {
      cargaIMirrored = { tipo: 'placas', placas: s.carga.placas };
    }
    return {
      carga: esCardio ? null : s.carga || null,
      cargaI: esCardio ? null : cargaIMirrored,
      esUnilateral: esUni,
      pesoD: esCardio ? '' : s.peso || '',
      repsD: esCardio ? '' : s.reps || '',
      pesoI: esUni ? (s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso || '') : '',
      repsI: esUni ? (s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps || '') : '',
      rir: esCardio ? '' : s.rir || '',
      nota: s.nota || '',
      completado: Boolean(s.completado && s.estado !== 'no_hecha'),
      repsParciales: esCardio ? 0 : s.repsParciales || 0,
      esDropset: !esCardio && Boolean(s.esDropset && s.drops && s.drops.length > 0),
      drops: !esCardio && s.esDropset && s.drops ? s.drops : [],
      estado: s.estado || 'normal',
      tipo: s.tipo || 'normal',
      repsMin: s.repsMin ?? null,
      repsMax: s.repsMax ?? null,
      esRestPause: Boolean(s.esRestPause),
      origenSesion: ej.origenSesion || 'rutina',
      ordenSesion,
      ...(esCardio ? {
        esCardio: true,
        tiempo: s.tiempoCardio || '',
        velocidad: s.velocidad || '',
        distancia: s.distancia || '',
        ritmo: s.ritmo || '',
        nivelCardio: s.nivelCardio || '',
        intensidad: s.intensidad || '',
        modoTiempo: ej.modoTiempo || 'min',
        modoMetricaCardio: ej.modoMetricaCardio || 'velocidad',
      } : {}),
    };
  }));
}
function crearSerieVacia(): SerieEjecucion {
  return {
    id: generarIdTemporal(),
    peso: '',
    reps: '',
    pesoI: '',
    repsI: '',
    rir: '',
    nota: '',
    completado: false,
    estado: 'normal',
    repsParciales: 0,
    tieneParciales: false,
    esDropset: false,
    esRestPause: false,
    drops: [],
  };
}
function crearCargaInicial(preferencia: ReturnType<typeof normalizarPreferenciaCarga>): CargaSerie | undefined {
  if (preferencia.tipo === 'placas') return { tipo: 'placas', placas: 0 };
  if (preferencia.tipo === 'discos_barra' || preferencia.tipo === 'discos_maquina') {
    return {
      tipo: preferencia.tipo,
      pesoBase: preferencia.tipo === 'discos_barra' ? preferencia.pesoBarra : preferencia.pesoBase,
      discosPorLado: [],
    };
  }
  return undefined;
}
/**
 * El modo guardado solo se usa si alguna serie lo respalda. Así los borradores
 * antiguos que cambiaron el encabezado sin cambiar la carga no muestran un
 * modo que no se corresponde con sus datos.
 */
function resolverModoCargaEjercicio(ej: EjercicioState): TipoCarga {
  if (ej.modoKg && ej.series.some((serie) => (serie.carga?.tipo ?? 'kg') === ej.modoKg)) {
    return ej.modoKg;
  }
  return inferirTipoCargaDesdeSeries(ej.series);
}
function resolverModoRepsEjercicio(ej: EjercicioState): 'reps' | 'rango' {
  if (ej.modoReps) return ej.modoReps;
  return ej.series.some((serie) => serie.repsMin || serie.repsMax) ? 'rango' : 'reps';
}

/** Copia profunda de series para que el nuevo ejercicio no comparta referencias. */
function heredarSeries(series: SerieEjecucion[]): SerieEjecucion[] {
  return series.map((serie) => ({
    ...serie,
    id: generarIdTemporal(),
    drops: (serie.drops || []).map((drop) => ({ ...drop })),
  }));
}
function esIdTemporal(id: string): boolean {
  return id.includes('.') || id.startsWith('draft_') || id.startsWith('temp_');
}
/** Convierte un valor numérico de texto a número, o null si no es válido. */
function numeroONull(valor?: string): number | null {
  if (!valor) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}
const SENSACIONES_EJERCICIO = [
  { emoji: '🙂', etiqueta: 'Buena' },
  { emoji: '😐', etiqueta: 'Normal' },
  { emoji: '🔥', etiqueta: 'Alta fatiga' },
] as const;
type IconoCargaSesion =
  | 'barbell-outline'
  | 'document-text-outline'
  | 'refresh-circle-outline'
  | 'play-circle-outline';
function PantallaCargaSesion({
  titulo,
  subtitulo,
  icono,
  onClose,
  topInset,
  gutter,
}: {
  titulo: string;
  subtitulo: string;
  icono: IconoCargaSesion;
  onClose: () => void;
  topInset: number;
  gutter: number;
}) {
  const progreso = useSharedValue(0.08);
  useEffect(() => {
    progreso.value = withTiming(0.92, {
      duration: 1100,
      easing: Easing.out(Easing.cubic),
    });
  }, [progreso]);
  const barraEstilo = useAnimatedStyle(() => ({
    width: `${Math.min(100, Math.max(8, progreso.value * 100))}%`,
  }));
  return (
    <View style={styles.cargaContainer}>
      <Pressable
        onPress={onClose}
        hitSlop={10}
        style={[
          styles.cargaCloseBtn,
          { top: topInset + 12, right: Math.max(gutter, 16) },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Cancelar carga de la sesión"
      >
        <Ionicons name="close" size={20} color={noir.platinum} />
      </Pressable>
      <View style={styles.cargaCard}>
        <View style={styles.cargaIconBox}>
          <Ionicons name={icono} size={28} color={noir.lavender} />
        </View>
        <Text style={styles.cargaKicker}>RUTINIA · PREPARANDO SESIÓN</Text>
        <Text style={styles.cargaTitulo}>{titulo}</Text>
        <Text style={styles.cargaSubtitulo}>{subtitulo}</Text>
        <View
          style={styles.cargaBarraTrack}
          accessibilityRole="progressbar"
          accessibilityLabel={titulo}
        >
          <Animated.View style={[styles.cargaBarraFill, barraEstilo]}>
            <LinearGradient
              colors={[noir.info, '#2DD4BF', noir.mint]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
            />
          </Animated.View>
        </View>
        <View style={styles.cargaEstadoRow}>
          <ActivityIndicator size="small" color={noir.mint} />
          <Text style={styles.cargaEstadoText}>Un momento, estamos preparando todo…</Text>
        </View>
      </View>
    </View>
  );
}
export default function EjecutarEntrenamientoModal({
  visible,
  registro,
  fecha,
  onClose,
  onGuardado,
  modoReanudar = false,
  modoResumen = false,
}: Props) {
  const esModoResumen = Boolean(modoResumen || (registro?.completado && !modoReanudar));
  const claveSesion =
    visible && registro
      ? `${registro.id}|${registro.fecha}|${
          fecha ? `${fecha.getFullYear()}-${fecha.getMonth() + 1}-${fecha.getDate()}` : ''
        }|${modoReanudar ? 'reanudar' : 'normal'}|${esModoResumen ? 'resumen' : 'entrenar'}`
      : '';
  // ── Responsive layout centralizado con useLayout ───────────────────────────
  const {
    width,
    height: alturaPantalla,
    isLandscape,
    isTablet,
    gutter,
    contentMaxWidth,
    topInset,
    barBottomPadding,
    isKeyboardVisible,
  } = useLayout();
  const dockHeight = isLandscape ? 76 : 98;
  const [focusTeclado, setFocusTeclado] = useState<FocusTeclado>(null);
  // Altura real del teclado táctil de entrenamiento, para no tapar el campo activo.
  const [altoTecladoEntrenamiento, setAltoTecladoEntrenamiento] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const nodoFocoRef = useRef<View | null>(null);
  const registrarNodoFoco = useCallback((nodo: View | null) => {
    // Solo guardamos nodos válidos: al cambiar de fila, el desmontaje del ref
    // anterior no debe borrar el nodo nuevo ya registrado.
    if (nodo) nodoFocoRef.current = nodo;
  }, []);
  const scrollBottomPad = (
    focusTeclado
      ? Math.max(altoTecladoEntrenamiento + 16, 320)
      : isKeyboardVisible
      ? 16
      : dockHeight
  ) + barBottomPadding + 20;
  const [ejerciciosState, setEjerciciosState] = useState<EjercicioState[]>([]);
  const ejerciciosStateActualRef = useRef(ejerciciosState);
  const [preferenciasCarga, setPreferenciasCarga] = useState<Record<string, ReturnType<typeof normalizarPreferenciaCarga>>>({});
  const [ejercicioActivoIndex, setEjercicioActivoIndex] = useState(0);
  // Espejo síncrono del índice activo: evita que un guardado en vuelo escriba
  // un índice anterior y que la sesión reanude en el ejercicio equivocado.
  const ejercicioActivoIndexRef = useRef(0);
  const [notasSesion, setNotasSesion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [historialMap, setHistorialMap] = useState<HistoricoMap>({});
  // ESTADO DE LOBBY / PRE-PARTIDA
  const [enLobby, setEnLobby] = useState(true);
  // CARGA / TRANSICIÓN DE SESIÓN
  const [claveCargada, setClaveCargada] = useState('');
  const [cargandoSesion, setCargandoSesion] = useState(false);
  const [iniciandoSesion, setIniciandoSesion] = useState(false);
  const iniciandoSesionRef = useRef(false);
  // TIMER PERSISTENTE (Único cronómetro de la sesión)
  const [estadoTimer, setEstadoTimer] = useState<EstadoTimer | null>(null);
  const [segundosTranscurridos, setSegundosTranscurridos] = useState(0);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // MODAL RESUMEN Y CONFIRMACIÓN
  const [resumenVisible, setResumenVisible] = useState(false);
  // ESTADOS PARA MENÚS DE SERIE, EJERCICIO E INTERCAMBIO
  const [serieMenu, setSerieMenu] = useState<{ ejIdx: number; sIdx: number } | null>(null);
  const [ejercicioMenu, setEjercicioMenu] = useState<number | null>(null);
  const [selectorIntercambio, setSelectorIntercambio] = useState<{ ejIdx: number; modo: 'solo_hoy' | 'rutina'; accion?: 'agregar'; posicion?: number } | null>(null);
  const selectorAtrasRef = useRef<(() => void) | null>(null);
  // Protección contra el segundo toque de un doble toque al cerrar el selector:
  // evita que alcance "Terminar", el botón de cerrar o el gesto Atrás de la sesión.
  const selectorCierreRecienteRef = useRef(false);
  const selectorCierreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const SELECTOR_CLOSE_GUARD_MS = 500;
  const selectorRecienCerrado = () => selectorCierreRecienteRef.current;
  const cerrarSelectorIntercambio = () => {
    selectorCierreRecienteRef.current = true;
    if (selectorCierreTimerRef.current) {
      clearTimeout(selectorCierreTimerRef.current);
    }
    selectorCierreTimerRef.current = setTimeout(() => {
      selectorCierreRecienteRef.current = false;
      selectorCierreTimerRef.current = null;
    }, SELECTOR_CLOSE_GUARD_MS);
    setSelectorIntercambio(null);
  };
  const [alcanceAgregar, setAlcanceAgregar] = useState<{ modo: 'solo_hoy' | 'rutina'; posicion: 'final' | 'despues' } | null>(null);
  const [reemplazoMenu, setReemplazoMenu] = useState<{ ejIdx: number } | null>(null);
  const [previaEjercicio, setPreviaEjercicio] = useState<{ ejIdx: number; nombre: string } | null>(null);
  const [notaEnfocada, setNotaEnfocada] = useState(false);
  const [carruselArrastrando, setCarruselArrastrando] = useState(false);
  const [configuracionCargaModal, setConfiguracionCargaModal] = useState<{
    ejIdx: number;
    tipo?: TipoCarga;
  } | null>(null);
  useEffect(() => { leerPreferenciasCarga().then(setPreferenciasCarga).catch(() => undefined); }, []);
  useEffect(() => { ejerciciosStateActualRef.current = ejerciciosState; }, [ejerciciosState]);
  const [confirmacionPermanente, setConfirmacionPermanente] = useState<{
    ejIdx: number;
    nombreOriginal: string;
    nombreRutinaOriginal: string;
    nuevoNombre: string;
    ejercicioAnterior: EjercicioState;
    ejercicioNuevo: EjercicioState;
  } | null>(null);
  const [confirmacionEliminarEjercicio, setConfirmacionEliminarEjercicio] = useState<{
    ejIdx: number;
    nombre: string;
    mensaje: string;
  } | null>(null);
  const [confirmacionDuplicado, setConfirmacionDuplicado] = useState<{
    nombre: string;
    modo: 'solo_hoy' | 'rutina';
    posicion: number;
  } | null>(null);
  // SNACKBAR CON DESHACER / ACCIÓN (6 SEGUNDOS)
  const [snackbar, setSnackbar] = useState<{ mensaje: string; onDeshacer?: () => void; textoAccion?: string } | null>(null);
  const snackbarTimerRef = useRef<any>(null);
  const syncDiaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrarSnackbar = (mensaje: string, onDeshacer?: () => void, textoAccion?: string) => {
    if (snackbarTimerRef.current) clearTimeout(snackbarTimerRef.current);
    setSnackbar({ mensaje, onDeshacer, textoAccion });
    snackbarTimerRef.current = setTimeout(() => {
      setSnackbar(null);
    }, 6000);
  };
  useEffect(
    () => () => {
      if (snackbarTimerRef.current) clearTimeout(snackbarTimerRef.current);
      if (syncDiaTimerRef.current) clearTimeout(syncDiaTimerRef.current);
    },
    []
  );
  // Al cerrar el modal se limpia todo el estado de la sesión para que la próxima
  // apertura nunca muestre ni un frame del contenido anterior.
  useEffect(() => {
    if (visible) return;
    const limpieza = setTimeout(() => {
      setClaveCargada('');
      setCargandoSesion(false);
      setIniciandoSesion(false);
      iniciandoSesionRef.current = false;
      setResumenVisible(false);
      setEnLobby(true);
      setEjerciciosState([]);
      ejerciciosStateActualRef.current = [];
      setNotasSesion('');
      setHistorialMap({});
      setEstadoTimer(null);
      setSegundosTranscurridos(0);
      setEjercicioActivoIndex(0);
      ejercicioActivoIndexRef.current = 0;
      setFocusTeclado(null);
      setSerieMenu(null);
      setEjercicioMenu(null);
      setSelectorIntercambio(null);
      setAlcanceAgregar(null);
      setReemplazoMenu(null);
      setPreviaEjercicio(null);
      setNotaEnfocada(false);
      setConfiguracionCargaModal(null);
      setConfirmacionPermanente(null);
      setConfirmacionEliminarEjercicio(null);
      setConfirmacionDuplicado(null);
      setSnackbar(null);
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }, 0);
    return () => clearTimeout(limpieza);
  }, [visible]);
  // Cargar o restaurar sesión
  useEffect(() => {
    if (!visible || !registro) return;
    let cancelado = false;
    const claveObjetivo = claveSesion;
    const cargarSesion = async () => {
      const [borradorPrevio, prefsLocales] = await Promise.all([
        obtenerBorradorSesion(registro.id),
        leerPreferenciasCarga().catch(() => ({} as Record<string, ReturnType<typeof normalizarPreferenciaCarga>>)),
      ]);
      if (cancelado) return;
      setPreferenciasCarga(prefsLocales);
      let parsedEjercicios: EjercicioState[] = [];
      let notasTexto = '';
      if (!esModoResumen && borradorPrevio && borradorPrevio.ejerciciosState && borradorPrevio.ejerciciosState.length > 0) {
        parsedEjercicios = borradorPrevio.ejerciciosState.map((ej) => {
          const esCardioEj = detectarCardio(ej.nombre, ej.esCardio);
          const prefEj = prefsLocales[normalizarNombreParaPreferencia(ej.nombre)];
          const esUniRestaurado = !esCardioEj && (
            typeof ej.esUnilateral === 'boolean'
              ? ej.esUnilateral
              : typeof prefEj?.esUnilateral === 'boolean'
              ? prefEj.esUnilateral
              : parsearEjercicioInfo({ nombre: ej.nombre }).esUnilateral
          );
          return {
            ...ej,
            esCardio: esCardioEj,
            esUnilateral: esUniRestaurado,
            series: ej.series.map((s) => {
              const estado = s.estado || (s.tipo === 'fallo' ? 'fallo' : 'normal');
              return {
                ...s,
                repsParciales: s.repsParciales || 0,
                tieneParciales: Boolean(s.tieneParciales || (s.repsParciales && s.repsParciales > 0)),
                esDropset: Boolean(s.esDropset || (s.drops && s.drops.length > 0)),
                esRestPause: Boolean(s.esRestPause),
                drops: s.drops ? s.drops.map((d) => ({ ...d })) : [],
                estado,
                tipo: s.tipo || (estado === 'fallo' ? 'fallo' : 'normal'),
                // Un estado no_hecha nunca puede quedar completado; fallo en RIR mantiene el check actual.
                completado: estado === 'no_hecha' ? false : s.completado,
                rir: estado === 'fallo' && !s.rir ? '0' : s.rir,
                repsMin: s.repsMin,
                repsMax: s.repsMax,
              };
            }),
          };
        });
        notasTexto = borradorPrevio.notasSesion || '';
      } else {
        const notaSesionGuardada = parsearNotasSesion(registro.notas);
        // Las notas por ejercicio se guardan como filas 📌 para que conserven
        // el nombre del ejercicio al que pertenecen.
        const notasEjercicio = new Map<string, string>();
        (registro.ejercicios_registro || []).forEach((fila) => {
          const parsed = parsearNotaEjercicio(fila as any);
          if (parsed && parsed.nota) {
            const clave =
              normalizarNombreEjercicio(parsearEjercicioInfo({ nombre: parsed.nombreEjercicio }).nombreLimpio) ||
              parsed.nombreEjercicio.trim().toLowerCase();
            notasEjercicio.set(clave, parsed.nota);
          }
        });
        const obsExistente = (registro.ejercicios_registro || []).find((e) =>
          e.nombre.includes('📌 [OBSERVACIONES]')
        );
        notasTexto =
          notaSesionGuardada.nota ||
          (obsExistente
            ? obsExistente.nombre.replace('📌 [OBSERVACIONES] ', '').trim()
            : '');
        const ejsPure = ordenarPorOrdenSesion(
          (registro.ejercicios_registro || []).filter(
            (e) => !e.nombre.startsWith('📌')
          )
        );
        parsedEjercicios = ejsPure.map((e, ejIdx) => {
          const parsed = parsearEjercicioInfo(e);
          let cargasGuardadas: any[] = [];
          try { cargasGuardadas = JSON.parse((e as any).detalles_json || '[]'); } catch { cargasGuardadas = []; }
          const tieneSeriesEnJson =
            cargasGuardadas.length > 1 ||
            cargasGuardadas.some(
              (c) =>
                c?.pesoD ||
                c?.repsD ||
                c?.pesoI ||
                c?.repsI ||
                c?.carga ||
                c?.tiempo ||
                typeof c?.completado === 'boolean'
            );
          const numSeries = tieneSeriesEnJson
            ? Math.max(cargasGuardadas.length, parsed.detallesSets.length, Number(e.series) || 0, 1)
            : parsed.detallesSets.length > 0
            ? Math.max(parsed.detallesSets.length, Number(e.series) || 0, 1)
            : Number(e.series) || 1;
          const esCardioEj = detectarCardio(parsed.nombreLimpio, parsed.esCardio);
          const prefEj = prefsLocales[normalizarNombreParaPreferencia(parsed.nombreLimpio)];
          const tieneUniExplicitoJson = cargasGuardadas.some((c) => typeof c?.esUnilateral === 'boolean');
          const esUniEj =
            !esCardioEj &&
            (parsed.detallesSets.some((d) => Boolean(d.pesoI || d.repsI || d.placasI))
              ? true
              : tieneUniExplicitoJson
              ? Boolean(cargasGuardadas.find((c) => typeof c?.esUnilateral === 'boolean')?.esUnilateral)
              : parsed.esUnilateral
              ? true
              : typeof prefEj?.esUnilateral === 'boolean'
              ? prefEj.esUnilateral
              : false);
          const seriesArray: SerieEjecucion[] = Array.from({ length: numSeries }, (_, i) => {
            const sDetail = parsed.detallesSets[i];
            const detJson = cargasGuardadas[i] || {};
            let pesoStr = detJson.pesoD || sDetail?.pesoD || (e.peso ? e.peso.toString() : '');
            let repsStr = detJson.repsD || sDetail?.repsD || (e.repeticiones ? e.repeticiones.toString() : '');
            let pesoIStr = detJson.pesoI || sDetail?.pesoI || '';
            let repsIStr = detJson.repsI || sDetail?.repsI || '';
            let rirStr = detJson.rir || sDetail?.rir || '';
            let notaStr = detJson.nota || sDetail?.nota || '';
            if (!sDetail?.pesoD && !detJson.pesoD && sDetail?.resumen) {
              const matchK = sDetail.resumen.match(/(\d+(\.\d+)?)k/);
              if (matchK) pesoStr = matchK[1];
              const matchR = sDetail.resumen.match(/(\d+)r/);
              if (matchR) repsStr = matchR[1];
            }
            const rParciales = detJson.repsParciales || sDetail?.repsParciales || 0;
            const tieneP = Boolean(sDetail?.tieneParciales || rParciales > 0);
            const dropsFuente = Array.isArray(detJson.drops) && detJson.drops.length > 0 ? detJson.drops : (sDetail?.drops || []);
            const esDrop = Boolean(detJson.esDropset || sDetail?.esDropset || dropsFuente.length > 0);
            const dropsArray: DropItemEjecucion[] = dropsFuente.map((d: any, dIdx: number) => ({
              orden: d.orden || dIdx + 1,
              kg: d.kg != null ? String(d.kg) : '',
              reps: d.reps != null ? String(d.reps) : '',
              rir: d.rir != null ? String(d.rir) : undefined,
            }));
            const estado =
              detJson.estado ||
              sDetail?.estado ||
              (detJson.tipo === 'fallo' ? 'fallo' : 'normal');
            const cargaD =
              detJson.carga ||
              (sDetail?.placasD ? { tipo: 'placas' as const, placas: Number(sDetail.placasD) || 0 } : undefined) ||
              (!tieneSeriesEnJson && !parsed.detallesSets.length && prefEj?.tipo && prefEj.tipo !== 'kg'
                ? crearCargaInicial(prefEj)
                : undefined);
            const cargaI =
              detJson.cargaI ||
              (sDetail?.placasI ? { tipo: 'placas' as const, placas: Number(sDetail.placasI) || 0 } : undefined) ||
              (esUniEj && cargaD ? { ...cargaD } : undefined);
            return {
              id: i.toString() + Math.random().toString(),
              peso: pesoStr,
              reps: repsStr,
              pesoI: pesoIStr,
              repsI: repsIStr,
              carga: cargaD,
              cargaI,
              rir: estado === 'fallo' && !rirStr ? '0' : rirStr,
              nota: notaStr,
              completado:
                estado === 'no_hecha'
                  ? false
                  : typeof detJson.completado === 'boolean'
                  ? detJson.completado
                  : sDetail
                  ? sDetail.completado
                  : Boolean(e.completado),
              repsParciales: rParciales,
              tieneParciales: tieneP,
              esDropset: esDrop,
              esRestPause: Boolean(detJson.esRestPause || sDetail?.esRestPause),
              drops: dropsArray,
              estado,
              tipo: detJson.tipo || sDetail?.tipo || 'normal',
              repsMin: detJson.repsMin ?? sDetail?.repsMin ?? undefined,
              repsMax: detJson.repsMax ?? sDetail?.repsMax ?? undefined,
              tiempoCardio: sDetail?.tiempoCardio || detJson.tiempo || '',
              velocidad: sDetail?.velocidad || detJson.velocidad || '',
              distancia: sDetail?.distancia || detJson.distancia || '',
              ritmo: sDetail?.ritmo || detJson.ritmo || '',
              nivelCardio: sDetail?.nivelCardio || detJson.nivelCardio || '',
              intensidad: sDetail?.intensidad || detJson.intensidad || '',
            };
          });
          const claveNotaEj =
            normalizarNombreEjercicio(parsed.nombreLimpio) ||
            parsed.nombreLimpio.trim().toLowerCase();
          return {
            id: e.id,
            nombre: parsed.nombreLimpio,
            esCardio: esCardioEj,
            esUnilateral: esUniEj,
            modoKg: inferirTipoCargaDesdeSeries(seriesArray) !== 'kg'
              ? inferirTipoCargaDesdeSeries(seriesArray)
              : prefEj?.tipo,
            modoTiempo: (cargasGuardadas[0] as any)?.modoTiempo || (seriesArray[0]?.tiempoCardio?.includes(':') ? 'mmss' : 'min'),
            modoMetricaCardio: (cargasGuardadas[0] as any)?.modoMetricaCardio || inferirModoCardio(seriesArray[0]),
            series: seriesArray,
            sustituye_a_nombre: parsed.sustituyeANombre || (e as any).sustituye_a_nombre || null,
            sustituye_a_ejercicio_id: (e as any).sustituye_a_ejercicio_id || null,
            sustitucion_alcance: (e as any).sustitucion_alcance || null,
            notaEjercicio:
              notasEjercicio.get(claveNotaEj) ||
              notasEjercicio.get(parsed.nombreLimpio.trim().toLowerCase()) ||
              '',
            origenSesion: (cargasGuardadas[0] as any)?.origenSesion || 'rutina',
            ordenSesion:
              typeof e.orden === 'number' && Number.isFinite(e.orden)
                ? e.orden + 1
                : Number((cargasGuardadas[0] as any)?.ordenSesion) || ejIdx + 1,
          };
        });
      }
      const indiceRestaurado = limitarIndiceEjercicio(
        borradorPrevio?.ejercicioActivoIndex ?? inferirEjercicioActivo(parsedEjercicios),
        parsedEjercicios.length
      );
      setNotasSesion(notasTexto);
      setEjerciciosState(parsedEjercicios);
      ejercicioActivoIndexRef.current = indiceRestaurado;
      setEjercicioActivoIndex(indiceRestaurado);
      // Guardar borrador inicial solo si la sesión está en curso o nueva (no en modo resumen)
      if (!esModoResumen && (borradorPrevio || modoReanudar)) {
        const nombreRutina = registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento';
        await guardarBorradorSesion(registro.id, {
          nombreRutina,
          fechaISO: registro.fecha,
          notasSesion: notasTexto,
          ejerciciosState: parsedEjercicios,
          ejercicioActivoIndex: indiceRestaurado,
        });
        if (cancelado) return;
      }
      // Cargar historial previo para todos los ejercicios (rutina + fallback global para kg y placas)
      const map: HistoricoMap = {};
      if (registro.rutina_id) {
        const sesionPrevia = await obtenerHistorialPrevioRutina(registro.rutina_id, registro.fecha);
        if (!cancelado && sesionPrevia) {
          const dObj = new Date(sesionPrevia.fecha + 'T12:00:00');
          const fechaPrevStr = `${nombreDia(dObj)} ${dObj.getDate()}`;
          for (const ePrev of sesionPrevia.ejercicios_registro || []) {
            if (ePrev.nombre.startsWith('📌')) continue;
            const parsedPrev = parsearEjercicioInfo(ePrev);
            const clave = claveHistorialEjercicio(parsedPrev.nombreLimpio);
            let cargasPrevias: { carga?: CargaSerie | null; cargaI?: CargaSerie | null; estado?: string }[] = [];
            try { cargasPrevias = JSON.parse((ePrev as any).detalles_json || '[]'); } catch { cargasPrevias = []; }
            const sPrevArray: SerieHistorica[] = parsedPrev.detallesSets
              .filter((ds, idx) => ((cargasPrevias[idx]?.estado || ds.estado) !== 'no_hecha'))
              .map((ds) => {
                const detalleCarga = cargasPrevias[ds.setNum - 1];
                return {
                  tiempoCardio: ds.tiempoCardio || '',
                  velocidad: ds.velocidad || '',
                  distancia: ds.distancia || '',
                  ritmo: ds.ritmo || '',
                  nivelCardio: ds.nivelCardio || '',
                  intensidad: ds.intensidad || '',
                  peso: ds.pesoD || (ePrev.peso ? ePrev.peso.toString() : ''),
                  pesoI: ds.pesoI || '',
                  reps: ds.repsD || (ePrev.repeticiones ? ePrev.repeticiones.toString() : ''),
                  repsI: ds.repsI || '',
                  repsMin: ds.repsMin,
                  repsMax: ds.repsMax,
                  rir: ds.rir || '',
                  nota: ds.nota || '',
                  repsParciales: ds.repsParciales || 0,
                  esDropset: ds.esDropset || false,
                  drops: ds.drops ? ds.drops.map((d) => ({ ...d })) : [],
                  carga:
                    detalleCarga?.carga ||
                    (ds.placasD ? { tipo: 'placas', placas: Number(ds.placasD) || 0 } : undefined),
                  cargaI:
                    detalleCarga?.cargaI ||
                    (ds.placasI ? { tipo: 'placas', placas: Number(ds.placasI) || 0 } : undefined),
                };
              });
            const seriesFinales = sPrevArray.length > 0 ? sPrevArray : [
              {
                peso: ePrev.peso ? ePrev.peso.toString() : '',
                reps: ePrev.repeticiones ? ePrev.repeticiones.toString() : '',
                rir: '',
                nota: '',
                carga: cargasPrevias[0]?.carga || undefined,
                cargaI: cargasPrevias[0]?.cargaI || undefined,
              },
            ];
            if (tieneDatosSerieHistorica(seriesFinales)) {
              map[clave] = {
                fechaFormateada: fechaPrevStr,
                series: seriesFinales,
              };
            }
          }
        }
      }
      // Para cualquier ejercicio sin previa (sesiones libres, ejercicios nuevos/sustituidos o realizados en otra rutina)
      const faltantes = new Map<string, string>();
      for (const ej of parsedEjercicios) {
        const clave = claveHistorialEjercicio(ej.nombre);
        if (!map[clave] && !faltantes.has(clave)) {
          faltantes.set(clave, ej.nombre);
        }
      }
      if (!cancelado && faltantes.size > 0) {
        const entradas = await Promise.all(
          Array.from(faltantes.entries()).map(async ([clave, nombre]) => {
            const hist = await cargarHistoricoEjercicioIndividual(nombre, registro.fecha, registro.id);
            return [clave, hist] as const;
          })
        );
        for (const [clave, hist] of entradas) {
          if (hist && tieneDatosSerieHistorica(hist.series)) {
            map[clave] = hist;
          }
        }
      }
      if (cancelado) return;
      setHistorialMap(map);
      // Si estamos en modo resumen (sesión completada), no iniciar timer ni lobby
      if (esModoResumen) {
        let duracionSegs = parsearNotasSesion(registro.notas).duracionSegundos;
        if (duracionSegs <= 0) {
          try {
            const val = await AsyncStorage.getItem(`rutinia_duracion_${registro.id}`);
            if (val) {
              const num = Number(val);
              if (!isNaN(num) && num > 0) duracionSegs = num;
            }
          } catch {}
        }
        if (!cancelado) {
          setEstadoTimer(null);
          setSegundosTranscurridos(duracionSegs);
          setEnLobby(false);
          setResumenVisible(true);
        }
      } else if (borradorPrevio || modoReanudar) {
        // Restaurar únicamente una sesión que ya se inició.
        const timerState = await obtenerOIniciarTimer(registro.id);
        if (!cancelado) {
          setEstadoTimer(timerState);
          const segs = calcularSegundosTranscurridos(timerState);
          setSegundosTranscurridos(segs);
          setEnLobby(false);
        }
      }
    };
    const timer = setTimeout(() => {
      setCargandoSesion(true);
      setIniciandoSesion(false);
      iniciandoSesionRef.current = false;
      setResumenVisible(false);
      setEnLobby(!esModoResumen);
      setEjerciciosState([]);
      ejerciciosStateActualRef.current = [];
      setNotasSesion('');
      setHistorialMap({});
      setEstadoTimer(null);
      setSegundosTranscurridos(0);
      setEjercicioActivoIndex(0);
      ejercicioActivoIndexRef.current = 0;
      setFocusTeclado(null);
      setSerieMenu(null);
      setEjercicioMenu(null);
      setSelectorIntercambio(null);
      setAlcanceAgregar(null);
      setReemplazoMenu(null);
      setPreviaEjercicio(null);
      setNotaEnfocada(false);
      setConfiguracionCargaModal(null);
      setConfirmacionPermanente(null);
      setConfirmacionEliminarEjercicio(null);
      setConfirmacionDuplicado(null);
      setSnackbar(null);
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      void cargarSesion()
        .catch((error) => {
          console.warn('No se pudo preparar la sesión de entrenamiento:', error);
          if (!cancelado) {
            if (esModoResumen) {
              setResumenVisible(true);
            } else {
              setEnLobby(true);
            }
          }
        })
        .finally(() => {
          if (!cancelado) {
            setClaveCargada(claveObjetivo);
            setCargandoSesion(false);
          }
        });
    }, 0);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [visible, registro, modoReanudar, esModoResumen, claveSesion]);
  // Manejador del Interval del Timer (se actualiza cada 1 seg de manera eficiente)
  useEffect(() => {
    if (!visible || !estadoTimer) {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      return;
    }
    timerIntervalRef.current = setInterval(() => {
      const segs = calcularSegundosTranscurridos(estadoTimer);
      setSegundosTranscurridos(segs);
    }, 1000);
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [visible, estadoTimer]);
  // Estado y datos para el Modo Focus de Entrenamiento en Vivo.
  // Estos hooks deben ejecutarse antes del early return para no romper el
  // orden de hooks cuando `fecha` o `registro` cambian.
  const itemsCarrusel = useMemo(() => {
    return ejerciciosState.map((ej, idx) => ({
      id: ej.id || `ej-${idx}`,
      nombre: ej.nombre,
      completado: ej.series.length > 0 && ej.series.every((s) => s.completado || s.estado === 'no_hecha'),
      totalSeries: ej.series.filter((s) => s.estado !== 'no_hecha').length,
      seriesCompletadas: ej.series.filter((s) => s.completado && s.estado !== 'no_hecha').length,
      origenSesion: ej.origenSesion || 'rutina',
    }));
  }, [ejerciciosState]);
  const indexValido = Math.min(
    Math.max(0, ejercicioActivoIndex),
    Math.max(0, ejerciciosState.length - 1)
  );
  const ejActivo = ejerciciosState[indexValido] || ejerciciosState[0];
  const modoKgActivo = ejActivo ? resolverModoCargaEjercicio(ejActivo) : 'kg';
  const modoRepsActivo = ejActivo ? resolverModoRepsEjercicio(ejActivo) : 'reps';
  const seriesFocus = useMemo(() => {
    if (!ejActivo) return [];
    const hist = historialMap[claveHistorialEjercicio(ejActivo.nombre)] ?? historialMap[ejActivo.nombre];
    return ejActivo.series.map((s, sIdx) => {
      const prevSet = hist?.series[sIdx];
      const previaStr = prevSet
        ? formatearPreviaSerie({
            ...prevSet,
            esCardio: ejActivo.esCardio,
            esUnilateral: ejActivo.esUnilateral,
          })
        : undefined;
      return {
        id: s.id,
        setNum: sIdx + 1,
        peso: s.peso,
        reps: s.reps,
        pesoI: s.pesoI,
        repsI: s.repsI,
        repsMin: s.repsMin,
        repsMax: s.repsMax,
        carga: s.carga,
        cargaI: s.cargaI,
        rir: s.rir,
        tiempoCardio: s.tiempoCardio,
        velocidad: s.velocidad,
        distancia: s.distancia,
        ritmo: s.ritmo,
        nivelCardio: s.nivelCardio,
        intensidad: s.intensidad,
        completado: s.completado,
        previa: previaStr,
        repsParciales: s.repsParciales,
        esRestPause: s.esRestPause,
        tipo: s.tipo || 'normal',
        estado: s.estado || 'normal',
        drops: (s.drops || []).map((d) => ({
          orden: d.orden,
          peso: d.kg,
          reps: d.reps,
          rir: d.rir,
          completado: s.completado,
        })),
      };
    });
  }, [ejActivo, historialMap]);
  const esCardioActivo = Boolean(ejActivo && detectarCardio(ejActivo.nombre, ejActivo.esCardio));
  const modoTiempoActivo = ejActivo?.modoTiempo || 'min';
  const modoMetricaActivo = ejActivo?.modoMetricaCardio || 'velocidad';
  const cambiarModoCardio = (cambio: Partial<Pick<EjercicioState, 'modoTiempo' | 'modoMetricaCardio'>>) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => i === indexValido ? { ...ej, ...cambio } : ej);
      guardarDraftAuto(next);
      return next;
    });
  };
  const seriesCompletadasActivo = ejActivo
    ? ejActivo.series.filter((s) => s.completado && s.estado !== 'no_hecha').length
    : 0;
  const totalSeriesActivo = ejActivo?.series.filter((s) => s.estado !== 'no_hecha').length || 0;
  const indiceSerieDockRaw =
    ejActivo?.series.findIndex((s) => !s.completado && s.estado !== 'no_hecha') ?? -1;
  const indiceSerieDock = indiceSerieDockRaw >= 0 ? indiceSerieDockRaw : null;
  const siguienteEjercicioIdx =
    indexValido + 1 < ejerciciosState.length ? indexValido + 1 : null;
  const todasCompletadasActivo = Boolean(ejActivo?.series.length) && ejActivo.series.every((s) => s.completado || s.estado === 'no_hecha');
  // Mantiene el campo activo de la tabla visible por encima del teclado de
  // entrenamiento al enfocar una celda o al avanzar de campo/serie. Solo
  // desplaza lo necesario para evitar saltos al cambiar entre campos.
  useEffect(() => {
    if (!focusTeclado || altoTecladoEntrenamiento <= 0) return;
    const temporizador = setTimeout(() => {
      const nodo = nodoFocoRef.current;
      const scroll = scrollRef.current;
      // El handle nativo del ScrollView define el área visible real, también en web.
      const viewport = scroll?.getNativeScrollRef();
      if (!nodo || !scroll || !viewport) return;
      nodo.measureInWindow((_x, y, _ancho, alto) => {
        viewport.measureInWindow((_sx, sy, _sw, sh) => {
          const margen = 12;
          const limiteSuperior = sy + margen;
          const limiteInferior = sy + sh - altoTecladoEntrenamiento - margen;
          const espacioVisible = limiteInferior - limiteSuperior;
          let delta = 0;
          if (espacioVisible <= 0) {
            // El teclado cubre todo el área visible (p. ej. landscape muy bajo):
            // cualquier desplazamiento dejaría el campo oculto igualmente.
            return;
          }
          if (espacioVisible < alto) {
            // Cabe parte de la fila: llévala al borde superior para mostrar lo máximo posible.
            delta = y - limiteSuperior;
          } else if (y + alto > limiteInferior) {
            delta = y + alto - limiteInferior;
          } else if (y < limiteSuperior) {
            delta = y - limiteSuperior;
          }
          if (Math.abs(delta) < 1) return;
          scroll.scrollTo({
            y: Math.max(0, scrollOffsetRef.current + delta),
            animated: true,
          });
        });
      });
    }, 80);
    return () => clearTimeout(temporizador);
  }, [focusTeclado, altoTecladoEntrenamiento, isKeyboardVisible, alturaPantalla, width]);
  if (!fecha || !registro) return null;
  const sesionLista = !cargandoSesion && claveCargada === claveSesion;
  const cargaPorInicio = iniciandoSesion && !esModoResumen;
  const mostrarCarga =
    !sesionLista ||
    (esModoResumen && !resumenVisible) ||
    cargaPorInicio;
  const tituloCarga = cargaPorInicio
    ? 'Iniciando entrenamiento'
    : esModoResumen
    ? 'Cargando resumen'
    : modoReanudar
    ? 'Reanudando entrenamiento'
    : 'Preparando entrenamiento';
  const subtituloCarga = cargaPorInicio
    ? 'Activando el cronómetro y preparando la sesión...'
    : esModoResumen
    ? 'Organizando tus ejercicios, series y estadísticas...'
    : modoReanudar
    ? 'Recuperando tu progreso y ejercicios pendientes...'
    : 'Cargando ejercicios e historial reciente...';
  const iconoCarga: IconoCargaSesion = cargaPorInicio
    ? 'play-circle-outline'
    : esModoResumen
    ? 'document-text-outline'
    : modoReanudar
    ? 'refresh-circle-outline'
    : 'barbell-outline';
  const totalSeriesEnSesion = ejerciciosState.reduce((acc, ej) => acc + ej.series.filter((s) => s.estado !== 'no_hecha').length, 0);
  const totalSeriesCompletadas = ejerciciosState.reduce(
    (acc, ej) => acc + ej.series.filter((s) => s.completado && s.estado !== 'no_hecha').length,
    0
  );
  const totalSeriesNoHechas = ejerciciosState.reduce(
    (acc, ej) => acc + ej.series.filter((s) => s.estado === 'no_hecha').length,
    0
  );
  // Iniciar la sesión de entrenamiento desde el lobby
  const iniciarEntrenamiento = async () => {
    if (!registro || iniciandoSesionRef.current) return;
    iniciandoSesionRef.current = true;
    setIniciandoSesion(true);
    setFocusTeclado(null);
    await seguro(async () => {
      const st = await obtenerOIniciarTimer(registro.id);
        await guardarBorradorSesion(registro.id, {
          nombreRutina: registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento',
          fechaISO: registro.fecha,
          notasSesion,
          ejerciciosState: ejerciciosStateActualRef.current,
          ejercicioActivoIndex: ejercicioActivoIndexRef.current,
        });
      setEstadoTimer(st);
      setSegundosTranscurridos(calcularSegundosTranscurridos(st));
      setEnLobby(false);
    });
    iniciandoSesionRef.current = false;
    setIniciandoSesion(false);
  };
  // Pausar o reanudar el timer
  const togglePausaTimer = async () => {
    if (!estadoTimer) return;
    const nuevoSt = await alternarPausaTimer(estadoTimer);
    setEstadoTimer(nuevoSt);
    setSegundosTranscurridos(calcularSegundosTranscurridos(nuevoSt));
    await emitirCambioSesionActiva();
  };
  /**
   * Sincroniza en segundo plano la estructura del día actual (unilateralidad,
   * cantidad de series agregadas/quitadas y orden de ejercicios) con Supabase,
   * sin marcar la sesión como finalizada.
   */
  const programarPersistenciaEstructuraDia = (lista: EjercicioState[]) => {
    if (!registro || esModoResumen || registro.id.startsWith('local_')) return;
    if (syncDiaTimerRef.current) clearTimeout(syncDiaTimerRef.current);
    const registroId = registro.id;
    const snapshot = lista.map((ej, idx) => ({ ...ej, ordenSesion: idx + 1 }));
    syncDiaTimerRef.current = setTimeout(() => {
      void (async () => {
        try {
          const idsConOrden: { id: string; orden: number }[] = [];
          for (let idx = 0; idx < snapshot.length; idx++) {
            const ej = snapshot[idx];
            if (esIdTemporal(ej.id)) continue;
            const payload = construirPayloadEjercicio(ej);
            await actualizarEjecucionEjercicio(ej.id, {
              nombre: payload.nombreConDetalle,
              series: payload.numSeriesTotal,
              repeticiones: payload.repsPrimera,
              peso: payload.pesoPrimero,
              orden: idx,
              ejercicio_nombre: ej.nombre,
              detalles_json: serializarSeries(ej, idx + 1),
            });
            idsConOrden.push({ id: ej.id, orden: idx });
          }
          if (idsConOrden.length > 0) {
            await actualizarOrdenEjerciciosRegistro(idsConOrden);
          }
          // Asegura que el registro actual no quede desactualizado en memoria de Home/Calendario
          if (registro.id === registroId) {
            emitirCambioDatos();
          }
        } catch (err) {
          console.warn('Auto-persistencia de estructura del día omitida:', err);
        }
      })();
    }, 450);
  };

  const guardarDraftAuto = (
    nextState: EjercicioState[],
    nTexto: string = notasSesion,
    indiceActivo: number = ejercicioActivoIndexRef.current
  ) => {
    if (!registro || esModoResumen) return;
    const nombreRutina = registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento';
    guardarBorradorSesion(registro.id, {
      nombreRutina,
      fechaISO: registro.fecha,
      notasSesion: nTexto,
      ejerciciosState: nextState,
      ejercicioActivoIndex: limitarIndiceEjercicio(indiceActivo, nextState.length),
    });
  };
  const fijarIndiceActivo = (index: number, total: number = ejerciciosState.length) => {
    const siguiente = limitarIndiceEjercicio(index, total);
    ejercicioActivoIndexRef.current = siguiente;
    setEjercicioActivoIndex(siguiente);
    return siguiente;
  };
  const seleccionarEjercicioActivo = (index: number) => {
    const siguiente = fijarIndiceActivo(index);
    setFocusTeclado(null);
    guardarDraftAuto(ejerciciosState, notasSesion, siguiente);
    if (scrollOffsetRef.current > 24) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  };
  /**
   * Persiste el orden actual de la sesión en la rutina base. Solo se ejecuta
   * cuando el usuario pulsa expresamente la acción del aviso.
   */
  const guardarOrdenPermanente = async (lista: EjercicioState[]) => {
    const rutinaId = registro?.rutina_id;
    if (!rutinaId) {
      mostrarSnackbar('Esta sesión no está vinculada a una rutina.');
      return;
    }

    try {
      const referencias = lista.map((ej) => ({
        id: ej.id,
        nombre: ej.nombre,
        nombreRespaldo:
          ej.sustitucion_alcance === 'solo_hoy' ? ej.sustituye_a_nombre : null,
        origenSesion: ej.origenSesion,
      }));
      const { actualizados, total } = await guardarOrdenEnRutina(rutinaId, referencias, registro?.id);

      if (total === 0) {
        mostrarSnackbar('La rutina ya no existe. El orden de hoy se mantiene.');
      } else if (actualizados === 0) {
        mostrarSnackbar(
          'La rutina cambió y no se pudo guardar el orden. El orden de hoy se mantiene.'
        );
      } else if (actualizados < total) {
        mostrarSnackbar(
          'Orden guardado. La rutina cambió: se conservaron sus ejercicios nuevos.'
        );
      } else {
        mostrarSnackbar('Orden guardado en la rutina.');
      }
    } catch (err) {
      console.warn('No se pudo guardar el orden en la rutina:', err);
      mostrarSnackbar(
        'No se pudo guardar el orden en la rutina. El orden de hoy se mantiene.'
      );
    }
  };
  /**
   * Reordena los ejercicios solo para la sesión actual. Mantiene seleccionado
   * el mismo ejercicio activo recalculando su índice por id.
   */
  const moverEjercicio = (desde: number, hasta: number) => {
    if (esModoResumen || !registro) return;
    if (desde === hasta) return;

    const actuales =
      ejerciciosStateActualRef.current.length > 0
        ? ejerciciosStateActualRef.current
        : ejerciciosState;
    if (
      desde < 0 ||
      hasta < 0 ||
      desde >= actuales.length ||
      hasta >= actuales.length
    ) {
      return;
    }

    const indiceActivoPrevio = limitarIndiceEjercicio(
      ejercicioActivoIndexRef.current,
      actuales.length
    );
    const idActivo = actuales[indiceActivoPrevio]?.id;
    const reordenado = reordenarEjercicios(actuales, desde, hasta).map(
      (ej, idx) => ({ ...ej, ordenSesion: idx + 1 })
    );

    ejerciciosStateActualRef.current = reordenado;
    setEjerciciosState(reordenado);

    let nuevoIndice = indiceActivoPrevio;
    if (idActivo) {
      const encontrado = reordenado.findIndex((ej) => ej.id === idActivo);
      if (encontrado >= 0) nuevoIndice = encontrado;
    }
    nuevoIndice = fijarIndiceActivo(nuevoIndice, reordenado.length);
    setFocusTeclado(null);
    guardarDraftAuto(reordenado, notasSesion, nuevoIndice);
    programarPersistenciaEstructuraDia(reordenado);

    if (registro.rutina_id) {
      mostrarSnackbar(
        'Orden cambiado solo para hoy',
        () => {
          void guardarOrdenPermanente(reordenado);
        },
        'Guardar en la rutina'
      );
    } else {
      mostrarSnackbar('Orden de la sesión actualizado', () => {
        const restaurado = actuales.map((ej, idx) => ({
          ...ej,
          ordenSesion: idx + 1,
        }));
        ejerciciosStateActualRef.current = restaurado;
        setEjerciciosState(restaurado);
        const indiceRestaurado = fijarIndiceActivo(
          indiceActivoPrevio,
          restaurado.length
        );
        guardarDraftAuto(restaurado, notasSesion, indiceRestaurado);
        programarPersistenciaEstructuraDia(restaurado);
      });
    }
  };
  const cambiarNotasSesion = (texto: string) => {
    setNotasSesion(texto);
    guardarDraftAuto(ejerciciosState, texto);
  };
  const cambiarNotaEjercicioActivo = (ejIdx: number, texto: string) => {
    setEjerciciosState((prev) => {
      const next = prev.map((e, i) => (i === ejIdx ? { ...e, notaEjercicio: texto } : e));
      guardarDraftAuto(next, notasSesion, ejIdx);
      return next;
    });
  };
  const alternarSensacionEjercicio = (ejIdx: number, etiqueta: string) => {
    setEjerciciosState((prev) => {
      const next = prev.map((e, i) => {
        if (i !== ejIdx) return e;
        const partes = (e.notaEjercicio || '')
          .split('·')
          .map((p) => p.trim())
          .filter(Boolean);
        const yaEstaba = partes.some((p) => p.toLowerCase() === etiqueta.toLowerCase());
        const etiquetasFijas = new Set(SENSACIONES_EJERCICIO.map((s) => s.etiqueta.toLowerCase()));
        const sinSensaciones = partes.filter((p) => !etiquetasFijas.has(p.toLowerCase()));
        const siguientes = yaEstaba ? sinSensaciones : [...sinSensaciones, etiqueta];
        return { ...e, notaEjercicio: siguientes.join(' · ') };
      });
      guardarDraftAuto(next, notasSesion, ejIdx);
      return next;
    });
  };
  const establecerUnilateralEjercicio = (ejIdx: number, activar: boolean) => {
    const ejObjetivo = ejerciciosState[ejIdx];
    if (ejObjetivo) {
      const clavePref = normalizarNombreParaPreferencia(ejObjetivo.nombre);
      const prefActual = preferenciasCarga[clavePref] || PREFERENCIA_CARGA_POR_DEFECTO;
      const prefNueva = { ...prefActual, esUnilateral: activar };
      guardarPreferenciaCarga(ejObjetivo.nombre, prefNueva).catch(() => undefined);
      setPreferenciasCarga((prev) => ({ ...prev, [clavePref]: prefNueva }));
      if (registro?.rutina_id && ejObjetivo.origenSesion !== 'solo_hoy') {
        actualizarModalidadEjercicioEnRutina(
          registro.rutina_id,
          ejObjetivo.nombre,
          activar,
          ejObjetivo.sustituye_a_nombre
        ).catch(() => undefined);
      }
    }
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIdx || ej.esUnilateral === activar) return ej;
        return {
          ...ej,
          esUnilateral: activar,
          series: activar
            ? ej.series.map((serie) => ({
                ...serie,
                cargaI:
                  serie.cargaI ??
                  (serie.carga
                    ? {
                        ...serie.carga,
                        discosPorLado: (serie.carga.discosPorLado || []).map((item) => ({ ...item })),
                      }
                    : undefined),
                pesoI: serie.pesoI !== undefined && serie.pesoI !== '' ? serie.pesoI : serie.peso,
                repsI: serie.repsI !== undefined && serie.repsI !== '' ? serie.repsI : serie.reps,
              }))
            : ej.series,
        };
      });
      guardarDraftAuto(next);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
  };
  const obtenerPreferenciaEjercicio = (ej: EjercicioState) =>
    preferenciasCarga[normalizarNombreParaPreferencia(ej.nombre)] || PREFERENCIA_CARGA_POR_DEFECTO;
  const preferenciaActiva = ejActivo ? obtenerPreferenciaEjercicio(ejActivo) : PREFERENCIA_CARGA_POR_DEFECTO;
  const resumenEquipoActivo =
    modoKgActivo === 'kg'
      ? 'Entrada directa en kg'
      : modoKgActivo === 'placas'
      ? preferenciaActiva.kgPorPlaca
        ? `${preferenciaActiva.kgPorPlaca} kg por placa`
        : 'Sin equivalencia en kg'
      : modoKgActivo === 'discos_barra'
      ? `Barra ${preferenciaActiva.pesoBarra} kg · ${preferenciaActiva.discosDisponibles.length} discos`
      : `Base ${preferenciaActiva.pesoBase} kg · ${preferenciaActiva.discosDisponibles.length} discos`;
  const ejercicioConfig =
    configuracionCargaModal !== null ? ejerciciosState[configuracionCargaModal.ejIdx] : null;
  const tipoConfig = ejercicioConfig
    ? configuracionCargaModal?.tipo || resolverModoCargaEjercicio(ejercicioConfig)
    : 'kg';
  /**
   * El encabezado de Carga es la única fuente de verdad del modo. Al cambiarlo
   * se convierten todas las series del ejercicio para que las celdas y el
   * teclado editen siempre la misma unidad.
   */
  const aplicarModoCarga = (modo: TipoCarga) => {
    const ej = ejerciciosState[indexValido];
    if (!ej) return;
    const clave = normalizarNombreParaPreferencia(ej.nombre);
    const preferencia = { ...obtenerPreferenciaEjercicio(ej), tipo: modo };
    guardarPreferenciaCarga(ej.nombre, preferencia).catch(() => undefined);
    setPreferenciasCarga((prev) => ({ ...prev, [clave]: preferencia }));
    setEjerciciosState((prev) => {
      const next = prev.map((item, i) => {
        if (i !== indexValido) return item;
        return {
          ...item,
          modoKg: modo,
          series: item.series.map((serie) => {
            const principal = convertirCargaAModo(serie.carga, modo, serie.peso, preferencia);
            if (!item.esUnilateral) {
              return { ...serie, carga: principal.carga, peso: principal.peso };
            }
            const izquierdo = convertirCargaAModo(
              serie.cargaI,
              modo,
              serie.pesoI !== undefined && serie.pesoI !== '' ? serie.pesoI : serie.peso,
              preferencia
            );
            return {
              ...serie,
              carga: principal.carga,
              peso: principal.peso,
              cargaI: izquierdo.carga,
              pesoI: izquierdo.peso,
            };
          }),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const aplicarModoReps = (modo: 'reps' | 'rango') => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => (i === indexValido ? { ...ej, modoReps: modo } : ej));
      guardarDraftAuto(next);
      return next;
    });
  };
  // Cambiar un campo de una serie
  const cambiarCampoSerie = (
    ejIndex: number,
    sIndex: number,
    campo: keyof SerieEjecucion,
    val: any
  ) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        return {
          ...ej,
          series: ej.series.map((s, sj) => (sj === sIndex ? { ...s, [campo]: val } : s)),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const agregarSerieAEjercicio = (ejIndex: number) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        const ultimaSerie = ej.series[ej.series.length - 1];
        return {
          ...ej,
          series: [
            ...ej.series,
            {
              id: Date.now().toString() + Math.random().toString(),
              peso: ultimaSerie ? ultimaSerie.peso : '',
              reps: ultimaSerie ? ultimaSerie.reps : '',
              pesoI: ultimaSerie ? ultimaSerie.pesoI : '',
              repsI: ultimaSerie ? ultimaSerie.repsI : '',
              tiempoCardio: ultimaSerie?.tiempoCardio || '',
              velocidad: ultimaSerie?.velocidad || '',
              distancia: ultimaSerie?.distancia || '',
              ritmo: ultimaSerie?.ritmo || '',
              nivelCardio: ultimaSerie?.nivelCardio || '',
              intensidad: ultimaSerie?.intensidad || '',
              repsMin: ultimaSerie?.repsMin,
              repsMax: ultimaSerie?.repsMax,
              carga: ultimaSerie?.carga ? { ...ultimaSerie.carga } : undefined,
              cargaI: ultimaSerie?.cargaI ? { ...ultimaSerie.cargaI } : undefined,
              rir: ultimaSerie ? ultimaSerie.rir : '',
              nota: '',
              completado: false,
              estado: 'normal' as const,
              tipo: ultimaSerie?.tipo || 'normal',
              repsParciales: 0,
              tieneParciales: false,
              esDropset: false,
              esRestPause: false,
              drops: [],
            },
          ],
        };
      });
      guardarDraftAuto(next);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
  };
  const duplicarSerie = (ejIndex: number, sIndex: number) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        const sTarget = ej.series[sIndex];
        const copia: SerieEjecucion = {
          ...sTarget,
          id: Date.now().toString() + Math.random().toString(),
          completado: false,
          estado: 'normal',
          drops: sTarget.drops.map((d) => ({ ...d })),
        };
        const nuevasSeries = [...ej.series];
        nuevasSeries.splice(sIndex + 1, 0, copia);
        return {
          ...ej,
          series: nuevasSeries,
        };
      });
      guardarDraftAuto(next);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
  };
  const toggleRepsParciales = (ejIndex: number, sIndex: number, valorDirecto?: number) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        return {
          ...ej,
          series: ej.series.map((s, sj) => {
            if (sj !== sIndex) return s;
            const nuevoTiene = valorDirecto !== undefined ? valorDirecto > 0 : !s.tieneParciales;
            const repsParcialesFinal =
              valorDirecto !== undefined
                ? valorDirecto
                : nuevoTiene && (!s.repsParciales || s.repsParciales <= 0)
                ? 3
                : nuevoTiene
                ? s.repsParciales
                : 0;
            return {
              ...s,
              tieneParciales: nuevoTiene,
              repsParciales: repsParcialesFinal,
            };
          }),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const toggleDropset = (ejIndex: number, sIndex: number) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        return {
          ...ej,
          series: ej.series.map((s, sj) => {
            if (sj !== sIndex) return s;
            const nuevoTiene = !s.esDropset;
            let nuevosDrops = s.drops;
            if (nuevoTiene && s.drops.length === 0) {
              const kgSugerido = calcularKgSugeridoDrop(s.peso || '0');
              nuevosDrops = [{ orden: 1, kg: kgSugerido, reps: '', rir: '' }];
            }
            return {
              ...s,
              esDropset: nuevoTiene,
              drops: nuevosDrops,
            };
          }),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const cambiarCampoDrop = (
    ejIndex: number,
    sIndex: number,
    dropIndex: number,
    campo: keyof DropItemEjecucion,
    val: string
  ) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        return {
          ...ej,
          series: ej.series.map((s, sj) => {
            if (sj !== sIndex) return s;
            return {
              ...s,
              drops: s.drops.map((d, di) => (di === dropIndex ? { ...d, [campo]: val } : d)),
            };
          }),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const toggleCompletarSerie = (ejIndex: number, sIndex: number) => {
    const s = ejerciciosState[ejIndex]?.series[sIndex];
    if (!s) return;
    if (!s.completado || s.estado === 'no_hecha') {
      if (s.esDropset && s.drops.length > 0) {
        const dropIncompleto = s.drops.find((d) => !d.reps || d.reps.trim() === '' || Number(d.reps) <= 0);
        if (dropIncompleto) {
          mostrarMensaje(
            'Drop incompleto',
            `El Drop #${dropIncompleto.orden} no tiene repeticiones. Complétalo o quítalo antes de confirmar la serie.`
          );
          return;
        }
      }
    }
    setEjerciciosState((prev) => {
      const next = prev.map((ej, index) => index !== ejIndex ? ej : {
        ...ej,
        series: ej.series.map((serie, indexSerie) => indexSerie !== sIndex ? serie : {
          ...serie,
          completado: !s.completado,
          estado: s.estado === 'no_hecha' ? 'normal' : serie.estado,
        }),
      });
      guardarDraftAuto(next);
      return next;
    });
  };

  /* FUNCIONES DE CONTROL PARA SMART WORKOUT KEYBOARD */
  const pasarASiguienteSerie = (ejIdx: number, sIdx: number) => {
    const ej = ejerciciosState[ejIdx];
    if (!ej) {
      setFocusTeclado(null);
      return;
    }
    if (sIdx + 1 < ej.series.length) {
      setFocusTeclado({ ejIdx, sIdx: sIdx + 1, campo: detectarCardio(ej.nombre, ej.esCardio) ? 'tiempo' : 'peso' });
    } else if (ejIdx + 1 < ejerciciosState.length) {
      seleccionarEjercicioActivo(ejIdx + 1);
      const siguiente = ejerciciosState[ejIdx + 1];
      setFocusTeclado({ ejIdx: ejIdx + 1, sIdx: 0, campo: detectarCardio(siguiente.nombre, siguiente.esCardio) ? 'tiempo' : 'peso' });
    } else {
      setFocusTeclado(null);
    }
  };
  const avanzarCampoTeclado = () => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx, campo, dropIdx } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    if (detectarCardio(ej.nombre, ej.esCardio)) {
      if (campo === 'tiempo') setFocusTeclado({ ejIdx, sIdx, campo: 'metricaCardio' });
      else if (campo === 'metricaCardio') setFocusTeclado({ ejIdx, sIdx, campo: 'intensidad' });
      else pasarASiguienteSerie(ejIdx, sIdx);
      return;
    }
    if (dropIdx !== undefined) {
      if (campo === 'peso') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'reps', dropIdx });
      } else if (campo === 'reps') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'rir', dropIdx });
      } else {
        const serie = ej.series[sIdx];
        if (serie && dropIdx + 1 < serie.drops.length) {
          setFocusTeclado({ ejIdx, sIdx, campo: 'peso', dropIdx: dropIdx + 1 });
        } else {
          pasarASiguienteSerie(ejIdx, sIdx);
        }
      }
      return;
    }
    if (ej.esUnilateral) {
      if (campo === 'peso') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'reps' });
      } else if (campo === 'reps') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'pesoI' });
      } else if (campo === 'pesoI') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'repsI' });
      } else if (campo === 'repsI') {
        const serie = ej.series[sIdx];
        if (serie?.tieneParciales || (serie?.repsParciales && serie.repsParciales > 0)) {
          setFocusTeclado({ ejIdx, sIdx, campo: 'parciales' });
        } else {
          setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
        }
      } else if (campo === 'parciales') {
        setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
      } else {
        pasarASiguienteSerie(ejIdx, sIdx);
      }
      return;
    }
    if (campo === 'peso') {
      setFocusTeclado({ ejIdx, sIdx, campo: 'reps' });
    } else if (campo === 'reps') {
      const serie = ej.series[sIdx];
      if (serie?.tieneParciales || (serie?.repsParciales && serie.repsParciales > 0)) {
        setFocusTeclado({ ejIdx, sIdx, campo: 'parciales' });
      } else {
        setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
      }
    } else if (campo === 'parciales') {
      setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
    } else {
      const serie = ej.series[sIdx];
      if (serie?.esDropset && serie.drops.length > 0) {
        setFocusTeclado({ ejIdx, sIdx, campo: 'peso', dropIdx: 0 });
      } else {
        pasarASiguienteSerie(ejIdx, sIdx);
      }
    }
  };
  const completarSerieDesdeTeclado = () => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx } = focusTeclado;
    toggleCompletarSerie(ejIdx, sIdx);
    pasarASiguienteSerie(ejIdx, sIdx);
  };
  const obtenerValorActualTeclado = (): string => {
    if (!focusTeclado) return '';
    const { ejIdx, sIdx, campo, dropIdx } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    const serie = ej?.series[sIdx];
    if (!serie) return '';
    if (campo === 'tiempo') return serie.tiempoCardio || '';
    if (campo === 'metricaCardio') return serie[campoMetricaCardio(ej.modoMetricaCardio)] || '';
    if (campo === 'intensidad') return serie.intensidad || '';
    const modoCarga = ej ? resolverModoCargaEjercicio(ej) : 'kg';
    if (campo === 'parciales') {
      return serie.repsParciales ? String(serie.repsParciales) : '';
    }
    if (dropIdx !== undefined) {
      const drop = serie.drops[dropIdx];
      if (!drop) return '';
      if (campo === 'peso') return drop.kg || '';
      if (campo === 'reps') return drop.reps || '';
      if (campo === 'rir') return drop.rir || '';
      return '';
    }
    if (campo === 'pesoI') {
      return modoCarga === 'placas'
        ? String(serie.cargaI?.placas || 0)
        : serie.pesoI !== undefined
        ? serie.pesoI
        : serie.peso;
    }
    if (campo === 'peso' && modoCarga === 'placas') return String(serie.carga?.placas || 0);
    if (campo === 'repsI') return serie.repsI !== undefined ? serie.repsI : serie.reps;
    return (serie as any)[campo] || '';
  };
  const obtenerValorPrevioSugerido = (): string | undefined => {
    if (!focusTeclado) return undefined;
    const { ejIdx, sIdx, campo } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    if (!ej) return undefined;
    const hist = historialMap[claveHistorialEjercicio(ej.nombre)] ?? historialMap[ej.nombre];
    if (campo === 'tiempo' || campo === 'metricaCardio' || campo === 'intensidad') {
      const clave = campo === 'tiempo' ? 'tiempoCardio' : campo === 'intensidad' ? 'intensidad' : campoMetricaCardio(ej.modoMetricaCardio);
      return (sIdx > 0 ? ej.series[sIdx - 1]?.[clave] : undefined) || hist?.series[sIdx]?.[clave];
    }
    if (campo === 'peso' || campo === 'pesoI') {
      const modoActual = resolverModoCargaEjercicio(ej);
      const cargaSerieAnterior = campo === 'pesoI' ? ej.series[sIdx - 1]?.cargaI : ej.series[sIdx - 1]?.carga;
      const tipoAnterior = cargaSerieAnterior?.tipo ?? 'kg';
      const tieneAnterior =
        sIdx > 0 &&
        ((tipoAnterior === 'placas' && (cargaSerieAnterior?.placas || 0) > 0) ||
          (tipoAnterior !== 'placas' && Boolean(ej.series[sIdx - 1]?.peso)));
      if (tieneAnterior && modoActual === tipoAnterior) {
        return tipoAnterior === 'placas'
          ? String(cargaSerieAnterior?.placas || 0)
          : campo === 'pesoI'
          ? ej.series[sIdx - 1]?.pesoI
          : ej.series[sIdx - 1]?.peso;
      }
      const cargaPrevia =
        campo === 'pesoI'
          ? hist?.series[sIdx]?.cargaI || hist?.series[sIdx]?.carga
          : hist?.series[sIdx]?.carga;
      const tipoPrevio = cargaPrevia?.tipo ?? 'kg';
      if (modoActual !== tipoPrevio) return undefined;
      return tipoPrevio === 'placas'
        ? String(cargaPrevia?.placas || 0)
        : campo === 'pesoI'
        ? hist?.series[sIdx]?.pesoI || hist?.series[sIdx]?.peso
        : hist?.series[sIdx]?.peso;
    }
    if (campo === 'reps' || campo === 'repsI') {
      if (sIdx > 0) {
        const repAnt =
          campo === 'repsI'
            ? ej.series[sIdx - 1]?.repsI || ej.series[sIdx - 1]?.reps
            : ej.series[sIdx - 1]?.reps;
        if (repAnt) return repAnt;
      }
      return campo === 'repsI'
        ? hist?.series[sIdx]?.repsI || hist?.series[sIdx]?.reps
        : hist?.series[sIdx]?.reps;
    }
    return undefined;
  };
  const actualizarValorDesdeTeclado = (nuevoValor: string) => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx, campo, dropIdx } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    if (campo === 'parciales') {
      const numVal = parseInt(nuevoValor, 10);
      const finalReps = isNaN(numVal) || numVal < 0 ? 0 : numVal;
      setEjerciciosState((prev) => {
        const next = prev.map((ej, i) => {
          if (i !== ejIdx) return ej;
          return {
            ...ej,
            series: ej.series.map((s, sj) => {
              if (sj !== sIdx) return s;
              return {
                ...s,
                repsParciales: finalReps,
                tieneParciales: finalReps > 0,
              };
            }),
          };
        });
        guardarDraftAuto(next);
        return next;
      });
      return;
    }
    if (dropIdx !== undefined) {
      const campoDrop = campo === 'peso' ? 'kg' : campo;
      cambiarCampoDrop(ejIdx, sIdx, dropIdx, campoDrop as any, nuevoValor);
      return;
    }
    // En modo placas la celda muestra y edita el número de placas, no kg.
    if ((campo === 'peso' || campo === 'pesoI') && resolverModoCargaEjercicio(ej) === 'placas') {
      const preferencia = obtenerPreferenciaEjercicio(ej);
      const placas = Math.max(0, parseInt(nuevoValor.replace(',', '.'), 10) || 0);
      const carga: CargaSerie = { tipo: 'placas', placas };
      actualizarCargaDesdeTeclado(carga, calcularKgDesdeCarga(carga, preferencia));
      return;
    }
    const campoReal = campo === 'tiempo' ? 'tiempoCardio'
      : campo === 'metricaCardio' ? campoMetricaCardio(ej.modoMetricaCardio) : campo;
    cambiarCampoSerie(ejIdx, sIdx, campoReal, nuevoValor);
  };
  const actualizarRangoDesdeTeclado = (repsMin?: number, repsMax?: number) => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx } = focusTeclado;
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIdx) return ej;
        return {
          ...ej,
          modoReps: repsMin != null || repsMax != null ? 'rango' : ej.modoReps,
          series: ej.series.map((serie, j) =>
            j !== sIdx ? serie : { ...serie, repsMin, repsMax }
          ),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };
  const actualizarCargaDesdeTeclado = (carga: CargaSerie, pesoKg: number | null) => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx, campo } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    const clave = normalizarNombreParaPreferencia(ej.nombre);
    const preferencia = preferenciasCarga[clave] || PREFERENCIA_CARGA_POR_DEFECTO;
    const actualizada = { ...preferencia, tipo: carga.tipo };
    guardarPreferenciaCarga(ej.nombre, actualizada).catch(() => undefined);
    setPreferenciasCarga((prev) => ({ ...prev, [clave]: actualizada }));
    const esIzquierdo = campo === 'pesoI';
    setEjerciciosState((prev) => {
      const next = prev.map((item, i) => i !== ejIdx ? item : ({ ...item, series: item.series.map((serie, j) => j !== sIdx ? serie : ({ ...serie, [esIzquierdo ? 'cargaI' : 'carga']: carga, [esIzquierdo ? 'pesoI' : 'peso']: pesoKg == null ? '' : String(pesoKg) })) }));
      guardarDraftAuto(next);
      return next;
    });
  };
  const eliminarSerieConDeshacer = (ejIndex: number, sIndex: number) => {
    const s = ejerciciosState[ejIndex]?.series[sIndex];
    if (!s) return;
    if (ejerciciosState[ejIndex].series.length === 1) {
      mostrarMensaje('No permitido', 'Un ejercicio debe tener al menos una serie.');
      return;
    }
    quitarSerieDeEjercicio(ejIndex, sIndex);
    mostrarSnackbar(`Serie #${sIndex + 1} eliminada`, () => {
      setEjerciciosState((prev) => {
        const next = prev.map((ej, i) => {
          if (i !== ejIndex) return ej;
          const nuevas = [...ej.series];
          nuevas.splice(sIndex, 0, s);
          return { ...ej, series: nuevas };
        });
        guardarDraftAuto(next);
        programarPersistenciaEstructuraDia(next);
        return next;
      });
    });
  };
  const quitarSerieDeEjercicio = (ejIndex: number, sIndex: number) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        if (ej.series.length === 1) return ej;
        return {
          ...ej,
          series: ej.series.filter((_, sj) => sj !== sIndex),
        };
      });
      guardarDraftAuto(next);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
  };
  const aplicarSeriesHistorial = (
    ejIndex: number,
    sesion: SesionHistorialEjercicio
  ) => {
    const seriesOrigen = sesion.series.some((s) => s.estado !== 'no_hecha')
      ? sesion.series.filter((s) => s.estado !== 'no_hecha')
      : sesion.series;
    if (!seriesOrigen.length) return;
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        const preferencia = obtenerPreferenciaEjercicio(ej);
        const esUniAplicado = !sesion.esCardio && Boolean(sesion.esUnilateral || ej.esUnilateral);
        const nuevasSeries = seriesOrigen.map((historica, serieIdx) => {
          const baseSerie = ej.series[serieIdx] || crearSerieVacia();
          const cargaClonada = historica.carga
            ? {
                ...historica.carga,
                discosPorLado: historica.carga.discosPorLado?.map((d) => ({ ...d })),
              }
            : undefined;
          const cargaIClonada = historica.cargaI
            ? {
                ...historica.cargaI,
                discosPorLado: historica.cargaI.discosPorLado?.map((d) => ({ ...d })),
              }
            : esUniAplicado && cargaClonada
            ? { ...cargaClonada }
            : undefined;
          let peso = historica.pesoD > 0 ? String(historica.pesoD) : '';
          let pesoI = historica.pesoI > 0 ? String(historica.pesoI) : '';
          if (cargaClonada?.tipo === 'placas' && !peso && preferencia.kgPorPlaca) {
            peso = recalcularPesoDeCarga(cargaClonada, preferencia, '').peso;
          }
          if (cargaIClonada?.tipo === 'placas' && !pesoI && preferencia.kgPorPlaca) {
            pesoI = recalcularPesoDeCarga(cargaIClonada, preferencia, '').peso;
          }
          return {
            ...baseSerie,
            id: baseSerie.id || generarIdTemporal(),
            completado: false,
            estado: 'normal' as const,
            tiempoCardio: historica.tiempoCardio || '',
            velocidad: historica.velocidad > 0 ? String(historica.velocidad) : '',
            distancia: historica.distancia > 0 ? String(historica.distancia) : '',
            ritmo: historica.ritmo || '',
            nivelCardio: historica.nivelCardio > 0 ? String(historica.nivelCardio) : '',
            intensidad: historica.intensidad || '',
            carga: cargaClonada,
            cargaI: cargaIClonada,
            peso,
            reps: historica.repsD > 0 ? String(historica.repsD) : '',
            repsMin: historica.repsMin ?? undefined,
            repsMax: historica.repsMax ?? undefined,
            pesoI,
            repsI: historica.repsI > 0 ? String(historica.repsI) : '',
            rir: historica.rir !== null ? String(historica.rir) : '',
            nota: historica.nota || '',
            repsParciales: historica.repsParciales || 0,
            tieneParciales: Boolean(historica.repsParciales > 0),
            esDropset: Boolean(
              historica.esDropset || historica.drops.length > 0
            ),
            drops: historica.drops.map((drop) => ({
              orden: drop.orden,
              kg: drop.kg > 0 ? String(drop.kg) : '',
              reps: drop.reps > 0 ? String(drop.reps) : '',
              rir: drop.rir !== null ? String(drop.rir) : '',
            })),
          };
        });
        return {
          ...ej,
          esUnilateral: esUniAplicado,
          esCardio: sesion.esCardio || ej.esCardio,
          modoTiempo: (seriesOrigen[0]?.tiempoCardio?.includes(':') ? 'mmss' : 'min') as ModoTiempoCardio,
          modoMetricaCardio: sesion.series[0]?.modoMetricaCardio || inferirModoCardio(nuevasSeries[0]),
          modoKg: inferirTipoCargaDesdeSeries(nuevasSeries),
          series: nuevasSeries,
        };
      });
      guardarDraftAuto(next);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
    mostrarSnackbar(
      `Series copiadas desde tu sesión del ${sesion.fecha
        .split('-')
        .reverse()
        .join('/')}.`
    );
  };
  const abrirPrevia = (ejIdx: number) => {
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    setPreviaEjercicio({ ejIdx, nombre: ej.nombre });
  };
  const abrirReemplazo = (ejIdx: number) => {
    setReemplazoMenu({ ejIdx });
  };
  const elegirModoReemplazo = (modo: 'solo_hoy' | 'rutina') => {
    const ejIdx = reemplazoMenu?.ejIdx;
    setReemplazoMenu(null);
    if (ejIdx === undefined) return;
    setTimeout(() => {
      setSelectorIntercambio({ ejIdx, modo });
    }, 160);
  };
  // Intercambiar Ejercicio
  const aplicarIntercambioEjercicio = async (
    ejIdx: number,
    nuevoNombre: string,
    modo: 'solo_hoy' | 'rutina'
  ) => {
    const ejActual = ejerciciosState[ejIdx];
    if (!ejActual) return;
    const nombreOriginal = ejActual.nombre;
    const nombreNuevoLimpio = nuevoNombre.trim();
    if (
      !nombreNuevoLimpio ||
      nombreNuevoLimpio.toLowerCase() === nombreOriginal.trim().toLowerCase()
    ) {
      return;
    }
    const yaExiste = ejerciciosState.some(
      (e, i) =>
        i !== ejIdx &&
        e.nombre.trim().toLowerCase() === nombreNuevoLimpio.toLowerCase()
    );
    if (yaExiste) {
      mostrarMensaje(
        'Ejercicio ya presente',
        `"${nombreNuevoLimpio}" ya está en este entrenamiento.`
      );
      return;
    }
    // Cargar historial del nuevo ejercicio (soporta kg y placas en cualquier rutina o sesión libre)
    const histNuevo = await cargarHistoricoEjercicioIndividual(
      nombreNuevoLimpio,
      registro?.fecha,
      registro?.id
    );
    if (histNuevo) {
      const clave = claveHistorialEjercicio(nombreNuevoLimpio);
      setHistorialMap((prev) => ({
        ...prev,
        [clave]: histNuevo,
      }));
    }
    const preferenciaNueva =
      (await leerPreferenciasCarga())[normalizarNombreParaPreferencia(nombreNuevoLimpio)] ||
      PREFERENCIA_CARGA_POR_DEFECTO;
    const esCardioNuevo = detectarCardio(nombreNuevoLimpio);
    const esUnilateralNuevo =
      !esCardioNuevo &&
      (typeof preferenciaNueva.esUnilateral === 'boolean'
        ? preferenciaNueva.esUnilateral
        : parsearEjercicioInfo({ nombre: nombreNuevoLimpio }).esUnilateral);
    const seriesNuevas: SerieEjecucion[] =
      modo === 'rutina'
        ? heredarSeries(ejActual.series)
        : [
            (() => {
              const serie = crearSerieVacia();
              serie.carga = crearCargaInicial(preferenciaNueva);
              if (esUnilateralNuevo) serie.cargaI = crearCargaInicial(preferenciaNueva);
              return serie;
            })(),
          ];
    // Reutilizamos el id real del registro para que el guardado actualice la
    // misma fila y el ejercicio anterior desaparezca también de la base de datos.
    const idEjercicio = esIdTemporal(ejActual.id)
      ? generarIdTemporal()
      : ejActual.id;
    const ejercicioNuevo: EjercicioState = {
      ...ejActual,
      id: idEjercicio,
      nombre: nombreNuevoLimpio,
      esUnilateral: esUnilateralNuevo,
      esCardio: detectarCardio(nombreNuevoLimpio),
      modoTiempo: 'min',
      modoMetricaCardio: 'velocidad',
      series: seriesNuevas,
      modoKg:
        modo === 'rutina' ? inferirTipoCargaDesdeSeries(seriesNuevas) : preferenciaNueva.tipo,
      modoReps: seriesNuevas.some((serie) => serie.repsMin || serie.repsMax) ? 'rango' : 'reps',
      sustituye_a_nombre: ejActual.sustituye_a_nombre || nombreOriginal,
      sustituye_a_ejercicio_id: ejActual.sustituye_a_ejercicio_id || null,
      sustitucion_alcance: modo,
      notaEjercicio: '',
    };
    setSelectorIntercambio(null);
    if (modo === 'solo_hoy') {
      const nuevoEjerciciosState = ejerciciosState.map((ejercicio, index) =>
        index === ejIdx ? ejercicioNuevo : ejercicio
      );
      setEjerciciosState(nuevoEjerciciosState);
      guardarDraftAuto(nuevoEjerciciosState, notasSesion, ejIdx);
      mostrarSnackbar(
        `"${nombreNuevoLimpio}" sustituye a "${nombreOriginal}" solo por hoy`,
        () => {
          setEjerciciosState((prev) => {
            if (prev[ejIdx]?.id !== ejercicioNuevo.id) return prev;
            const restaurado = [...prev];
            restaurado[ejIdx] = ejActual;
            guardarDraftAuto(restaurado, notasSesion, ejIdx);
            return restaurado;
          });
        }
      );
      return;
    }
    setConfirmacionPermanente({
      ejIdx,
      nombreOriginal,
      nombreRutinaOriginal:
        ejActual.sustitucion_alcance === 'solo_hoy' && ejActual.sustituye_a_nombre
          ? ejActual.sustituye_a_nombre
          : nombreOriginal,
      nuevoNombre: nombreNuevoLimpio,
      ejercicioAnterior: ejActual,
      ejercicioNuevo,
    });
  };
  const agregarEjercicioASesion = async (
    nombre: string,
    modo: 'solo_hoy' | 'rutina',
    posicion: number,
    permitirDuplicado = false
  ): Promise<void> => {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio || !registro) return;
    const duplicado = ejerciciosState.some((item) => item.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase());
    if (duplicado && !permitirDuplicado) {
      setConfirmacionDuplicado({ nombre: nombreLimpio, modo, posicion });
      return;
    }

    try {
      const historial = await cargarHistoricoEjercicioIndividual(nombreLimpio, registro.fecha, registro.id);
      if (historial) setHistorialMap((prev) => ({ ...prev, [claveHistorialEjercicio(nombreLimpio)]: historial }));
      const preferencia = (await leerPreferenciasCarga())[normalizarNombreParaPreferencia(nombreLimpio)] || PREFERENCIA_CARGA_POR_DEFECTO;
      const parseado = parsearEjercicioInfo({ nombre: nombreLimpio });
      const esCardioNuevo = detectarCardio(nombreLimpio, parseado.esCardio);
      const esUnilateralNuevo =
        !esCardioNuevo &&
        (typeof preferencia.esUnilateral === 'boolean'
          ? preferencia.esUnilateral
          : parseado.esUnilateral);
      const seriesBase: SerieEjecucion[] = historial?.series.length
        ? historial.series.map((serie: any) => ({
            ...crearSerieVacia(),
            tiempoCardio: serie.tiempoCardio || '',
            velocidad: serie.velocidad || '',
            distancia: serie.distancia || '',
            ritmo: serie.ritmo || '',
            nivelCardio: serie.nivelCardio || '',
            intensidad: serie.intensidad || '',
            peso: serie.peso || '',
            reps: serie.repsMin && serie.repsMax && serie.repsMin !== serie.repsMax ? '' : serie.reps || '',
            repsMin: serie.repsMin,
            repsMax: serie.repsMax,
            pesoI: serie.pesoI || '',
            repsI: serie.repsI || '',
            carga: serie.carga || crearCargaInicial(preferencia),
            cargaI: serie.cargaI || (esUnilateralNuevo ? crearCargaInicial(preferencia) : undefined),
            rir: serie.rir || '',
            repsParciales: serie.repsParciales || 0,
            tieneParciales: Boolean(serie.repsParciales),
            esDropset: Boolean(serie.esDropset),
            esRestPause: Boolean(serie.esRestPause),
            drops: (serie.drops || []).map((drop: any) => ({ ...drop, kg: String(drop.kg || '') })),
            completado: false,
          }))
        : Array.from({ length: 3 }, () => {
            const serie = crearSerieVacia();
            serie.carga = crearCargaInicial(preferencia);
            if (esUnilateralNuevo) serie.cargaI = crearCargaInicial(preferencia);
            return serie;
          });
      const indexInsercion = Math.min(Math.max(posicion, 0), ejerciciosState.length);
      const origenSesion = modo === 'solo_hoy' ? 'solo_hoy' : 'rutina';
      const nombreParaGuardar = esUnilateralNuevo ? `[U] ${nombreLimpio}` : nombreLimpio;
      const newEjercicio: EjercicioState = {
        id: generarIdTemporal(),
        nombre: nombreLimpio,
        esUnilateral: esUnilateralNuevo,
        esCardio: esCardioNuevo,
        series: seriesBase,
        notaEjercicio: '',
        origenSesion,
        ordenSesion: indexInsercion + 1,
        modoKg: inferirTipoCargaDesdeSeries(seriesBase),
        modoReps: seriesBase.some((serie) => serie.repsMin || serie.repsMax) ? 'rango' : 'reps',
      };

      if (modo === 'rutina') {
        if (!registro.rutina_id) throw new Error('Este entrenamiento no está vinculado a una rutina para guardar el ejercicio de forma permanente.');
        const referencia = seriesBase[0];
        await agregarEjercicioARutina(registro.rutina_id, {
          nombre: nombreParaGuardar,
          series: seriesBase.length,
          repeticiones: numeroONull(referencia?.reps),
          peso: numeroONull(referencia?.peso),
          repsMin: referencia?.repsMin ?? numeroONull(referencia?.reps),
          repsMax: referencia?.repsMax ?? numeroONull(referencia?.reps),
          detalles_json: serializarSeries(newEjercicio, indexInsercion + 1),
        }, indexInsercion, registro.id);
      }

      if (!registro.id.startsWith('local_')) {
        newEjercicio.id = await crearEjercicioRegistroSesion({
          registroId: registro.id,
          nombre: nombreParaGuardar,
          ejercicio_nombre: nombreLimpio,
          series: seriesBase.length,
          repeticiones: numeroONull(seriesBase[0]?.reps),
          peso: numeroONull(seriesBase[0]?.peso),
          orden: indexInsercion,
          detalles_json: serializarSeries(newEjercicio, indexInsercion + 1),
        });
      }

      const nextState = [...ejerciciosState];
      nextState.splice(indexInsercion, 0, newEjercicio);
      const conOrden = nextState.map((item, index) => ({ ...item, ordenSesion: index + 1 }));
      setEjerciciosState(conOrden);
      const foco = conOrden.findIndex((item) => item.id === newEjercicio.id);
      fijarIndiceActivo(foco, conOrden.length);
      setFocusTeclado(null);
      guardarDraftAuto(conOrden, notasSesion, foco);
      programarPersistenciaEstructuraDia(conOrden);
      if (modo === 'solo_hoy') {
        mostrarSnackbar(`“${nombreLimpio}” añadido a esta sesión`, () => {
          const rutinaId = registro.rutina_id;
          if (!rutinaId) {
            mostrarMensaje('No disponible', 'Esta sesión no está vinculada a una rutina.');
            return;
          }
          void agregarEjercicioARutina(rutinaId, {
            nombre: nombreLimpio,
            series: seriesBase.length,
            repeticiones: numeroONull(seriesBase[0]?.reps),
            peso: numeroONull(seriesBase[0]?.peso),
            repsMin: seriesBase[0]?.repsMin ?? numeroONull(seriesBase[0]?.reps),
            repsMax: seriesBase[0]?.repsMax ?? numeroONull(seriesBase[0]?.reps),
            detalles_json: JSON.stringify(seriesBase.map((serie) => ({ carga: serie.carga || null, cargaI: serie.cargaI || null, repsMin: serie.repsMin ?? null, repsMax: serie.repsMax ?? null, origenSesion: 'rutina' }))),
          }, indexInsercion, registro.id).then(() => {
            const actualizado = ejerciciosStateActualRef.current.map((item) => item.id === newEjercicio.id ? { ...item, origenSesion: 'rutina' as const } : item);
            ejerciciosStateActualRef.current = actualizado;
            setEjerciciosState(actualizado);
            guardarDraftAuto(actualizado);
            mostrarSnackbar(`“${nombreLimpio}” guardado en la rutina`);
          }).catch((error) => mostrarMensaje('No se pudo guardar', error?.message || 'Inténtalo de nuevo.'));
        }, 'Guardar en la rutina');
      } else {
        mostrarSnackbar(`“${nombreLimpio}” añadido a la sesión y a la rutina`);
      }
    } catch (error: any) {
      mostrarMensaje('No se pudo añadir el ejercicio', error?.message || 'Inténtalo de nuevo.');
    }
  };

  const consolidarCambioPermanente = (conf: {
    ejIdx: number;
    nombreOriginal: string;
    nombreRutinaOriginal: string;
    nuevoNombre: string;
    ejercicioAnterior: EjercicioState;
    ejercicioNuevo: EjercicioState;
  }) => {
    const { ejIdx, nombreOriginal, nuevoNombre, ejercicioAnterior, ejercicioNuevo } =
      conf;
    const nuevoEjerciciosState = ejerciciosState.map((ejercicio, index) =>
      index === ejIdx ? ejercicioNuevo : ejercicio
    );
    setEjerciciosState(nuevoEjerciciosState);
    guardarDraftAuto(nuevoEjerciciosState, notasSesion, ejIdx);
    const serieReferencia =
      ejercicioNuevo.series.find((serie) => serie.reps || serie.peso) ||
      ejercicioNuevo.series[0];
    const herencia = {
      series: ejercicioNuevo.series.length,
      repeticiones: numeroONull(serieReferencia?.reps),
      peso: numeroONull(serieReferencia?.peso),
    };
    let consolidado = false;
    const timerConsolidar = setTimeout(async () => {
      consolidado = true;
      if (registro?.rutina_id) {
        await reemplazarEjercicioEnRutina(
          registro.rutina_id,
          nombreOriginal,
          nuevoNombre,
          {
            herencia,
            nombreRespaldo:
              ejercicioAnterior.sustitucion_alcance &&
              ejercicioAnterior.sustituye_a_nombre
                ? ejercicioAnterior.sustituye_a_nombre
                : undefined,
          }
        ).catch((err) =>
          console.warn('Error reemplazando ejercicio en rutina:', err)
        );
      }
    }, 6000);
    mostrarSnackbar(
      `Cambio aplicado en la rutina: "${nuevoNombre}" heredó ${ejercicioNuevo.series.length} ${
        ejercicioNuevo.series.length === 1 ? 'serie' : 'series'
      }`,
      () => {
        if (consolidado) return;
        clearTimeout(timerConsolidar);
        setEjerciciosState((prev) => {
          if (prev[ejIdx]?.id !== ejercicioNuevo.id) return prev;
          const restaurado = [...prev];
          restaurado[ejIdx] = ejercicioAnterior;
          guardarDraftAuto(restaurado, notasSesion, ejIdx);
          return restaurado;
        });
      }
    );
  };
  const resumenHerenciaPermanente = (ejercicio: EjercicioState): string => {
    const total = ejercicio.series.length;
    const referencia =
      ejercicio.series.find((serie) => serie.reps || serie.peso) || ejercicio.series[0];
    const partes = [`${total} ${total === 1 ? 'serie' : 'series'}`];
    if (referencia?.reps) partes.push(`${referencia.reps} reps`);
    if (referencia?.peso) partes.push(`${referencia.peso} kg`);
    return partes.join(', ');
  };
  const eliminarEjercicioDeSesion = (ejIdx: number) => {
    if (ejerciciosState.length <= 1) {
      mostrarSnackbar('El entrenamiento debe tener al menos un ejercicio.');
      return;
    }
    const ejEliminado = ejerciciosState[ejIdx];
    if (!ejEliminado) return;
    const tieneSeriesCompletadas = ejEliminado.series.some((serie) => serie.completado);
    if (ejEliminado.origenSesion !== 'solo_hoy' || tieneSeriesCompletadas) {
      setConfirmacionEliminarEjercicio({
        ejIdx,
        nombre: ejEliminado.nombre,
        mensaje:
          ejEliminado.origenSesion === 'solo_hoy'
            ? 'Este ejercicio tiene series completadas. ¿Quieres quitarlo de todas formas?'
            : 'Este ejercicio pertenece a la rutina. Se quitará solo de esta sesión; no se borrarán sesiones pasadas ni futuras.',
      });
      return;
    }
    quitarEjercicioYGuardar(ejIdx);
  };
  const quitarEjercicioYGuardar = (ejIdx: number) => {
    const ejEliminado = ejerciciosState[ejIdx];
    if (!ejEliminado || ejerciciosState.length <= 1) return;
    const indiceAnterior = ejercicioActivoIndexRef.current;
    const nextState = ejerciciosState
      .filter((_, i) => i !== ejIdx)
      .map((ejercicio, index) => ({ ...ejercicio, ordenSesion: index + 1 }));
    const siguienteIndice = limitarIndiceEjercicio(
      ejIdx < indiceAnterior ? indiceAnterior - 1 : indiceAnterior,
      nextState.length
    );
    setFocusTeclado(null);
    setEjerciciosState(nextState);
    fijarIndiceActivo(siguienteIndice, nextState.length);
    guardarDraftAuto(nextState, notasSesion, siguienteIndice);
    mostrarSnackbar(`"${ejEliminado.nombre}" eliminado`, () => {
      const restaurado: EjercicioState[] = [...nextState];
      restaurado.splice(ejIdx, 0, ejEliminado);
      const restauradoOrdenado = restaurado.map((ejercicio, index) => ({ ...ejercicio, ordenSesion: index + 1 }));
      const indiceRestaurado = limitarIndiceEjercicio(indiceAnterior, restauradoOrdenado.length);
      setEjerciciosState(restauradoOrdenado);
      fijarIndiceActivo(indiceRestaurado, restaurado.length);
      guardarDraftAuto(restauradoOrdenado, notasSesion, indiceRestaurado);
    });
  };
  // Cálculo de Métricas Inteligentes para el Modal de Resumen
  const calcularMetricasResumen = () => {
    let volumenTotalKg = 0;
    const ejerciciosResumen: EjercicioResumen[] = ejerciciosState.map((ej) => {
      const esCardio = detectarCardio(ej.nombre, ej.esCardio);
      let maxPeso = 0;
      let maxReps = 0;
      let seriesCompletadas = 0;
      ej.series.forEach((s) => {
        if (s.completado && s.estado !== 'no_hecha') {
          seriesCompletadas++;
          if (esCardio) return;
          const pD = Number(s.peso) || 0;
          const rD = Number(s.reps) || 0;
          const pI = ej.esUnilateral ? Number(s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso) || 0 : 0;
          const rI = ej.esUnilateral ? Number(s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps) || 0 : 0;
          volumenTotalKg += pD * rD + pI * rI;
          if (s.esDropset && s.drops && s.drops.length > 0) {
            s.drops.forEach((d) => {
              const dKg = Number(d.kg) || 0;
              const dReps = Number(d.reps) || 0;
              volumenTotalKg += dKg * dReps;
            });
          }
          if (pD > maxPeso) {
            maxPeso = pD;
            maxReps = rD;
          }
          if (ej.esUnilateral && pI > maxPeso) {
            maxPeso = pI;
            maxReps = rI;
          }
        }
      });
      const histEj = historialMap[claveHistorialEjercicio(ej.nombre)] ?? historialMap[ej.nombre];
      const maxPesoHist = histEj
        ? Math.max(
            0,
            ...histEj.series.map((sh) =>
              Math.max(Number(sh.peso) || 0, Number(sh.pesoI) || 0)
            )
          )
        : 0;
      const tieneSobrecarga = maxPeso > 0 && maxPeso > maxPesoHist;
      const cardio = ej.series
        .filter((s) => s.completado && s.estado !== 'no_hecha')
        .reduce((acum, s) => {
          const minutos = parsearTiempoAMinutos(s.tiempoCardio);
          const medidas = resolverMedidasCardio({
            tiempoMin: minutos,
            velocidad: parsearNumeroCardio(s.velocidad),
            distancia: parsearNumeroCardio(s.distancia),
            ritmo: s.ritmo,
          });
          const intensidad = intensidadANivelNumerico(s.intensidad);
          return {
            minutos: acum.minutos + minutos,
            distancia: acum.distancia + medidas.distancia,
            minutosIntensidad: acum.minutosIntensidad + (intensidad > 0 ? minutos : 0),
            intensidad: acum.intensidad + intensidad * minutos,
          };
        }, { minutos: 0, distancia: 0, minutosIntensidad: 0, intensidad: 0 });
      return {
        id: ej.id,
        nombre: ej.nombre,
        esCardio,
        tiempoTotalMin: esCardio ? cardio.minutos : undefined,
        velocidadMedia: esCardio && cardio.minutos > 0 ? cardio.distancia / (cardio.minutos / 60) : undefined,
        intensidadResumen: esCardio && cardio.minutosIntensidad > 0
          ? `RPE ${formatearNumeroCardio(cardio.intensidad / cardio.minutosIntensidad)}/10` : undefined,
        esUnilateral: ej.esUnilateral,
        seriesTotal: ej.series.filter((s) => s.estado !== 'no_hecha').length,
        seriesCompletadas,
        seriesNoHechas: ej.series.filter((s) => s.estado === 'no_hecha').length,
        pesoMaximo: maxPeso,
        repsMaximas: maxReps,
        tieneSobrecarga,
        notaEjercicio: ej.notaEjercicio?.trim() || '',
        origenSesion: ej.origenSesion || 'rutina',
        ordenSesion: ej.ordenSesion ?? ejerciciosState.indexOf(ej) + 1,
        series: ej.series.map((s) => ({
          esCardio,
          tiempoCardio: s.tiempoCardio,
          velocidad: s.velocidad,
          distancia: s.distancia,
          ritmo: s.ritmo,
          nivelCardio: s.nivelCardio,
          intensidad: s.intensidad,
          peso: s.peso || '',
          reps: s.reps || '',
          pesoI: s.pesoI || '',
          repsI: s.repsI || '',
          carga: s.carga,
          cargaI: s.cargaI,
          completado: Boolean(s.completado),
          estado: s.estado || 'normal',
          tipo: s.tipo || 'normal',
          repsMin: s.repsMin,
          repsMax: s.repsMax,
          rir: s.rir || '',
          nota: s.nota || '',
        })),
      };
    });
    return { volumenTotalKg, ejerciciosResumen };
  };
  // Abrir Modal de Confirmación y Resumen
  // Pausa el timer automáticamente al ver el resumen para que no siga contando
  const abrirResumenConfirmacion = async () => {
    if (selectorRecienCerrado()) return;
    if (estadoTimer && !estadoTimer.pausado) {
      const pausado = await alternarPausaTimer(estadoTimer);
      setEstadoTimer(pausado);
      setSegundosTranscurridos(calcularSegundosTranscurridos(pausado));
      await emitirCambioSesionActiva();
    }
    setResumenVisible(true);
  };
  // Volver a editar desde el resumen: reanuda el timer si estaba corriendo o cierra si es solo lectura
  const volverAEditarDesdeResumen = async () => {
    if (esModoResumen) {
      setResumenVisible(false);
      onClose();
      return;
    }
    setResumenVisible(false);
    if (estadoTimer && estadoTimer.pausado) {
      const reanudado = await alternarPausaTimer(estadoTimer);
      setEstadoTimer(reanudado);
      setSegundosTranscurridos(calcularSegundosTranscurridos(reanudado));
      await emitirCambioSesionActiva();
    }
  };
  const construirPayloadEjercicio = (ej: EjercicioState) => {
    const esCardio = detectarCardio(ej.nombre, ej.esCardio);
    const primeraSerie = ej.series[0];
    const numSeriesTotal = ej.series.length;
    const repsPrimeraRaw = primeraSerie?.reps || (ej.esUnilateral ? primeraSerie?.repsI : '');
    const pesoPrimeroRaw = primeraSerie?.peso || (ej.esUnilateral ? primeraSerie?.pesoI : '');
    const repsPrimera = esCardio ? null : primeraSerie?.repsMin ?? (repsPrimeraRaw ? Number(repsPrimeraRaw) : null);
    const pesoPrimero = !esCardio && pesoPrimeroRaw ? Number(pesoPrimeroRaw) : null;
    const seriesTrabajadas = ej.series.filter((s) => s.estado !== 'no_hecha');
    const todasCompletadas =
      seriesTrabajadas.length > 0 && seriesTrabajadas.every((s) => s.completado);
    const tieneDatos = ej.series.some(
      (s) =>
        Boolean(
          s.peso ||
            s.reps ||
            s.tiempoCardio || s.velocidad || s.distancia || s.ritmo || s.nivelCardio || s.intensidad ||
            s.repsMin ||
            (s.carga?.tipo === 'placas' && (s.carga.placas || 0) > 0) ||
            (s.cargaI?.tipo === 'placas' && (s.cargaI.placas || 0) > 0) ||
            s.estado !== 'normal' ||
            s.pesoI ||
            s.repsI ||
            s.rir ||
            s.nota ||
            s.completado ||
            s.tieneParciales ||
            s.esDropset ||
            s.esRestPause
        )
    );
    const resumenSeries = tieneDatos
      ? ej.series
          .map((s, idx) => {
            if (esCardio) {
              const tiempo = s.tiempoCardio ? (s.tiempoCardio.includes(':') ? s.tiempoCardio : `${s.tiempoCardio}m`) : '';
              const partes = [
                s.estado === 'no_hecha' ? '[NH]' : s.tipo === 'calentamiento' ? '[W]' : s.tipo === 'intervalo' ? '[INT]' : '',
                tiempo,
                s.velocidad ? `${s.velocidad}km/h` : '',
                s.distancia ? `${s.distancia}km` : '',
                s.ritmo ? `${s.ritmo}/km` : '',
                s.nivelCardio ? `Nv${s.nivelCardio}` : '',
                s.intensidad ? (s.intensidad.startsWith('Z') ? s.intensidad : `RPE${s.intensidad}`) : '',
                s.nota ? `[${s.nota}]` : '',
                s.completado && s.estado !== 'no_hecha' ? '✓' : '',
              ];
              return `${idx + 1}ª: ${partes.filter(Boolean).join(' ')}`;
            }
            let dropsStr = '';
            if (s.esDropset && s.drops && s.drops.length > 0) {
              dropsStr = s.drops.map((d) => ` → ${d.kg}k ${d.reps}r${d.rir ? ` RIR ${d.rir}` : ''}`).join('') + ' ↓';
            }
            const tecnicaTag = s.esRestPause ? '[RP]' : '';
            if (ej.esUnilateral) {
              const placasDVal = s.carga?.tipo === 'placas' ? Math.floor(s.carga.placas || 0) : 0;
              const pD = [
                s.peso ? `${s.peso}k` : '',
                placasDVal > 0 ? `${placasDVal}pl` : '',
              ]
                .filter(Boolean)
                .join(' ');
              const rD = s.reps ? (s.repsParciales && s.repsParciales > 0 ? `${s.reps}r+${s.repsParciales}p` : `${s.reps}r`) : '';
              const strD = [pD, rD].filter(Boolean).join(' ');
              const pesoIVal = s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso;
              const placasIExplicita = s.cargaI?.tipo === 'placas' ? Math.floor(s.cargaI.placas || 0) : 0;
              const placasIVal =
                placasIExplicita > 0
                  ? placasIExplicita
                  : !s.pesoI && (!s.cargaI || s.cargaI.tipo === 'placas')
                  ? placasDVal
                  : 0;
              const repsIVal = s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps;
              const pI = [
                pesoIVal ? `${pesoIVal}k` : '',
                placasIVal > 0 ? `${placasIVal}pl` : '',
              ]
                .filter(Boolean)
                .join(' ');
              const rI = repsIVal ? (s.repsParciales && s.repsParciales > 0 ? `${repsIVal}r+${s.repsParciales}p` : `${repsIVal}r`) : '';
              const strI = [pI, rI].filter(Boolean).join(' ');
              const rir = s.rir ? `RIR ${s.rir}` : '';
              const n = s.nota ? `[${s.nota}]` : '';
              const estadoTag = s.estado === 'no_hecha' ? '[NH]' : s.estado === 'fallo' ? '[F]' : s.tipo === 'calentamiento' ? '[W]' : '';
              const objetivoTag = s.repsMin ? `[OBJ:${s.repsMin}${s.repsMax && s.repsMax !== s.repsMin ? `-${s.repsMax}` : ''}]` : '';
              const c = s.completado && s.estado !== 'no_hecha' ? '✓' : '';
              const resumenBrazo = `D ${strD} | I ${strI}`.trim();
              return `${idx + 1}ª: ${[estadoTag, tecnicaTag, resumenBrazo, objetivoTag, rir, dropsStr, n, c].filter(Boolean).join(' ')}`;
            } else {
              const placasVal = s.carga?.tipo === 'placas' ? Math.floor(s.carga.placas || 0) : 0;
              const p = [
                s.peso ? `${s.peso}k` : '',
                placasVal > 0 ? `${placasVal}pl` : '',
              ]
                .filter(Boolean)
                .join(' ');
              const r = s.reps ? (s.repsParciales && s.repsParciales > 0 ? `${s.reps}r+${s.repsParciales}p` : `${s.reps}r`) : '';
              const rir = s.rir ? `RIR ${s.rir}` : '';
              const n = s.nota ? `[${s.nota}]` : '';
              const estadoTag = s.estado === 'no_hecha' ? '[NH]' : s.estado === 'fallo' ? '[F]' : s.tipo === 'calentamiento' ? '[W]' : '';
              const objetivoTag = s.repsMin ? `[OBJ:${s.repsMin}${s.repsMax && s.repsMax !== s.repsMin ? `-${s.repsMax}` : ''}]` : '';
              const c = s.completado && s.estado !== 'no_hecha' ? '✓' : '';
              return `${idx + 1}ª: ${[estadoTag, tecnicaTag, p, r, objetivoTag, rir, dropsStr, n, c].filter(Boolean).join(' ')}`;
            }
          })
          .join(' • ')
      : '';
    const tagU = ej.esUnilateral ? '[U] ' : '';
    const nombreLimpio = ej.nombre.trim().replace(/^\[U(NILATERAL)?\]\s*/i, '');
    const nombreBase = tagU + nombreLimpio;
    const nombreConDetalle = resumenSeries ? `${nombreBase} (${resumenSeries})` : nombreBase;
    const totalParciales = ej.series.reduce((acc, s) => acc + (s.repsParciales || 0), 0);
    const allDrops = ej.series.flatMap((s) => (s.esDropset ? s.drops : []));
    return {
      nombreConDetalle,
      numSeriesTotal,
      repsPrimera,
      pesoPrimero,
      todasCompletadas,
      totalParciales,
      allDrops,
      ordenSesion: ejerciciosState.indexOf(ej) + 1,
    };
  };
  // Confirmar y Guardar Sesión en Supabase
  const guardarSesionFinal = () =>
    seguro(async () => {
      setGuardando(true);
      try {
        // El tiempo se calcula desde el estado real del cronómetro, no desde
        // un valor de pantalla que puede tener hasta un segundo de retraso.
        const segundosTimer = estadoTimer ? calcularSegundosTranscurridos(estadoTimer) : 0;
        const segundosFinales = Math.max(segundosTranscurridos, segundosTimer);
        setSegundosTranscurridos(segundosFinales);
        // Guardamos primero una copia local; la BD se actualiza al completar
        // el registro, pero así el tiempo no se pierde si falla la red.
        if (segundosFinales > 0) {
          try {
            await AsyncStorage.setItem(`rutinia_duracion_${registro.id}`, segundosFinales.toString());
          } catch (e) {
            console.warn('Error guardando duración final:', e);
          }
        }
        const idsConservados: string[] = [];
        const idsConOrden: { id: string; orden: number }[] = [];
        // Si una inserción no devuelve su id (por ejemplo, por permisos de
        // lectura), no podemos distinguirla de una fila obsoleta: mejor no
        // borrar nada que arriesgar datos válidos.
        let limpiezaSegura = true;
        if (syncDiaTimerRef.current) {
          clearTimeout(syncDiaTimerRef.current);
          syncDiaTimerRef.current = null;
        }
        for (let idx = 0; idx < ejerciciosState.length; idx++) {
          const ej = ejerciciosState[idx];
          const payload = construirPayloadEjercicio(ej);
          const datos = {
            nombre: payload.nombreConDetalle,
            series: payload.numSeriesTotal,
            repeticiones: payload.repsPrimera,
            peso: payload.pesoPrimero,
            orden: idx,
            completado: payload.todasCompletadas,
            ejercicio_nombre: ej.nombre,
            sustituye_a_nombre: ej.sustituye_a_nombre || null,
            sustituye_a_ejercicio_id: ej.sustituye_a_ejercicio_id || null,
            sustitucion_alcance: ej.sustitucion_alcance || null,
            reps_parciales: payload.totalParciales,
            drops: payload.allDrops,
            detalles_json: serializarSeries(ej, idx + 1),
          };
          // Si el id es temporal generado por sustitución, insertamos nueva fila
          if (esIdTemporal(ej.id)) {
            const filaId = await crearEjercicioRegistroSesion({
              registroId: registro.id,
              nombre: datos.nombre,
              ejercicio_nombre: datos.ejercicio_nombre,
              series: datos.series,
              repeticiones: datos.repeticiones,
              peso: datos.peso,
              orden: idx,
              completado: datos.completado,
              reps_parciales: datos.reps_parciales,
              drops: datos.drops,
              sustituye_a_nombre: datos.sustituye_a_nombre,
              sustituye_a_ejercicio_id: datos.sustituye_a_ejercicio_id,
              sustitucion_alcance: datos.sustitucion_alcance,
              detalles_json: datos.detalles_json,
            });
            if (filaId) {
              idsConservados.push(filaId);
              idsConOrden.push({ id: filaId, orden: idx });
            } else {
              limpiezaSegura = false;
            }
          } else {
            await actualizarEjecucionEjercicio(ej.id, datos);
            idsConservados.push(ej.id);
            idsConOrden.push({ id: ej.id, orden: idx });
          }
        }
        // Quita de la base cualquier ejercicio que haya quedado obsoleto por
        // una sustitución o eliminación durante la sesión.
        if (limpiezaSegura) {
          await eliminarEjerciciosObsoletos(registro.id, idsConservados);
        }
        // El orden se guarda en `ejercicios_registro.orden` (best-effort por si
        // aún no se ejecutó `supabase/06_orden_registro.sql`).
        await actualizarOrdenEjerciciosRegistro(idsConOrden);
        const planNombreFinal = registro.plan_nombre || registro.planes_entrenamiento?.nombre || null;
        const rutinaNombreFinal = registro.rutina_nombre || registro.rutinas?.nombre || null;
        const planIdFinal = registro.plan_id || registro.planes_entrenamiento?.id || null;
        await actualizarEstadoRegistro(registro.id, {
          completado: true,
          plan_id: planIdFinal,
          plan_nombre: planNombreFinal,
          rutina_nombre: rutinaNombreFinal,
        });
        // Duración real persistida en el registro (sin notas globales de sesión).
        await guardarNotaSesion(registro.id, '', segundosFinales);
        // Notas por ejercicio, siempre vinculadas al nombre del ejercicio.
        await sincronizarNotasEjercicios(
          registro.id,
          ejerciciosState.map((ej) => ({ nombre: ej.nombre, nota: ej.notaEjercicio }))
        );
        // Limpiar el borrador y timer en AsyncStorage
        await limpiarSesionActiva(registro.id);
        setResumenVisible(false);
        onGuardado();
        onClose();
        mostrarMensaje('¡Entrenamiento Guardado!', `Se registró el progreso del día ${nombreDia(fecha)}.`);
      } finally {
        setGuardando(false);
      }
    });
  /**
   * Edición de un resumen ya guardado: modifica únicamente series, notas y
   * observaciones. No toca el estado de la sesión, la fecha ni la duración.
   */
  const guardarEdicionesResumen = async (edicion: EdicionResumen) => {
    const cambiosPorId = new Map(edicion.ejercicios.map((item) => [item.id, item]));
    const ejerciciosActualizados = ejerciciosState.map((ej) => {
      const cambios = cambiosPorId.get(ej.id);
      if (!cambios) return ej;
      return {
        ...ej,
        notaEjercicio: cambios.notaEjercicio,
        series: ej.series.map((serie, sIdx) => {
          const serieEditada = cambios.series[sIdx];
          if (!serieEditada) return serie;
          return {
            ...serie,
            peso: serieEditada.peso,
            reps: serieEditada.reps,
            pesoI: serieEditada.pesoI,
            repsI: serieEditada.repsI,
            tiempoCardio: serieEditada.tiempoCardio,
            velocidad: serieEditada.velocidad,
            distancia: serieEditada.distancia,
            ritmo: serieEditada.ritmo,
            nivelCardio: serieEditada.nivelCardio,
            intensidad: serieEditada.intensidad,
            carga: serieEditada.carga,
            cargaI: serieEditada.cargaI,
            estado: serieEditada.estado ?? serie.estado,
            tipo: serieEditada.tipo ?? serie.tipo,
            repsMin: serieEditada.repsMin ?? serie.repsMin,
            repsMax: serieEditada.repsMax ?? serie.repsMax,
            rir: serieEditada.rir,
            nota: serieEditada.nota,
          };
        }),
      };
    });
    for (const ej of ejerciciosActualizados) {
      if (!cambiosPorId.has(ej.id) || ej.id.includes('.')) continue;
      const payload = construirPayloadEjercicio(ej);
      await actualizarEjecucionEjercicio(ej.id, {
        nombre: payload.nombreConDetalle,
        series: payload.numSeriesTotal,
        repeticiones: payload.repsPrimera,
        peso: payload.pesoPrimero,
        completado: payload.todasCompletadas,
        reps_parciales: payload.totalParciales,
        drops: payload.allDrops,
        detalles_json: serializarSeries(ej, ej.ordenSesion || payload.ordenSesion),
      });
    }
    await sincronizarNotasEjercicios(
      registro.id,
      ejerciciosActualizados.map((ej) => ({ nombre: ej.nombre, nota: ej.notaEjercicio }))
    );
    // Se conserva la duración ya registrada; solo cambia la nota visible.
    await guardarNotaSesion(registro.id, edicion.notasSesion, segundosTranscurridos);
    setEjerciciosState(ejerciciosActualizados);
    setNotasSesion(edicion.notasSesion);
  };
  // Descartar / Terminar Sesión sin guardar
  const descartarSesion = () =>
    seguro(async () => {
      if (registro) {
        await limpiarSesionActiva(registro.id);
      }
      setResumenVisible(false);
      onClose();
      mostrarMensaje('Entrenamiento terminado', 'La sesión se cerró sin guardarse en tu historial.');
    });
  const { volumenTotalKg, ejerciciosResumen } = calcularMetricasResumen();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={Platform.OS === 'web' ? true : false}
      onRequestClose={() => {
        if (selectorIntercambio) {
          if (selectorAtrasRef.current) {
            selectorAtrasRef.current();
          } else {
            cerrarSelectorIntercambio();
          }
          return;
        }
        if (selectorRecienCerrado()) return;
        onClose();
      }}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0}
      >
        <FondoPantalla variante="negro_gradiente">
          {mostrarCarga ? (
            <PantallaCargaSesion
              titulo={tituloCarga}
              subtitulo={subtituloCarga}
              icono={iconoCarga}
              onClose={onClose}
              topInset={topInset}
              gutter={gutter}
            />
          ) : esModoResumen ? null : (
          <View style={{ flex: 1, paddingTop: isLandscape ? Math.max(topInset, 6) : Math.max(topInset, Platform.OS === 'ios' ? 44 : 16) }}>
            {/* LOBBY PRE-PARTIDA */}
            {enLobby ? (
              <View style={[styles.lobbyContainer, { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%', paddingHorizontal: gutter }]}>
                {/* Header Lobby */}
                <View style={styles.lobbyHeaderRow}>
                  <Text style={styles.modalBadgeText}>PRE-ENTRENAMIENTO • {nombreDia(fecha)}</Text>
                  <Pressable onPress={onClose} style={styles.closeIconButton}>
                    <Ionicons name="close" size={22} color={noir.platinum} />
                  </Pressable>
                </View>
                {/* Routine Card Banner */}
                <View style={styles.lobbyHeroCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={styles.lobbyIconBox}>
                      <Ionicons name="flash" size={24} color={noir.lavender} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lobbyTitleText} numberOfLines={1}>
                        {registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento del Día'}
                      </Text>
                      <Text style={styles.lobbySubtext}>
                        {ejerciciosState.length} Ejercicios planificados • {totalSeriesEnSesion} Series
                      </Text>
                    </View>
                  </View>
                  <View style={styles.lobbyDivider} />
                  {/* Highlights Grid */}
                  <View style={styles.lobbyGrid}>
                    <View style={styles.lobbyGridItem}>
                      <Ionicons name="barbell-outline" size={16} color={noir.info} />
                      <Text style={styles.lobbyGridItemText}>Sobrecarga Activa</Text>
                    </View>
                    <View style={styles.lobbyGridItem}>
                      <Ionicons name="stats-chart-outline" size={16} color={noir.mint} />
                      <Text style={styles.lobbyGridItemText}>Seguimiento en Vivo</Text>
                    </View>
                  </View>
                </View>
                {/* Lista rápida de Ejercicios del Día */}
                <View style={{ flex: 1, marginTop: 10 }}>
                  <Text style={styles.inputLabelText}>Ejercicios de la Rutina ({ejerciciosState.length}):</Text>
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 20 }}
                  >
                    {ejerciciosState.map((ej, idx) => (
                      <View key={ej.id} style={styles.lobbyExerciseItem}>
                        <Text style={{ color: noir.info, fontFamily: fuentes.bold, width: 22 }}>
                          {idx + 1}.
                        </Text>
                        <Text style={{ color: noir.text, fontFamily: fuentes.bold, flex: 1 }}>
                          {ej.nombre}
                        </Text>
                        <Text style={{ color: noir.muted, fontFamily: fuentes.medium, fontSize: 11 }}>
                          {ej.series.length} series
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
                {/* Botón de Inicio de Impacto */}
                <View style={{ paddingBottom: Math.max(barBottomPadding, 16), paddingTop: 10 }}>
                  <BotonMetalLiquido
                    titulo="¡INICIAR ENTRENAMIENTO!"
                    onPress={iniciarEntrenamiento}
                    tamano="lg"
                    activo={visible}
                    style={{ alignSelf: 'stretch' }}
                  />
                </View>
              </View>
            ) : (
              /* PANTALLA PRINCIPAL: MODO FOCUS DE ENTRENAMIENTO EN VIVO */
              <View style={{ flex: 1, width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', position: 'relative' }}>
                {/* Top Header Shell: cronómetro HUD + rutina y plan de entrenamiento */}
                <View style={[styles.focusHeaderShell, { paddingHorizontal: gutter }]}>
                  <View style={styles.focusTopBar}>
                    <Pressable
                      onPress={() => {
                        if (selectorRecienCerrado()) return;
                        onClose();
                      }}
                      hitSlop={10}
                      style={styles.focusChevronBtn}
                      accessibilityLabel="Cerrar entrenamiento"
                    >
                      <Ionicons name="chevron-down" size={18} color={noir.platinum} />
                    </Pressable>
                    <Pressable
                      onPress={togglePausaTimer}
                      style={[
                        styles.focusTimerPill,
                        estadoTimer?.pausado && styles.focusTimerPillPaused,
                      ]}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={
                        estadoTimer?.pausado ? 'Cronómetro pausado, toca para reanudar' : 'Cronómetro en curso, toca para pausar'
                      }
                    >
                      <View
                        style={[
                          styles.focusLiveDot,
                          estadoTimer?.pausado && styles.focusLiveDotPaused,
                        ]}
                      />
                      <Ionicons
                        name="stopwatch-outline"
                        size={14}
                        color={estadoTimer?.pausado ? noir.champagne : noir.mint}
                      />
                      <Text
                        style={[
                          styles.focusTimerText,
                          estadoTimer?.pausado && styles.focusTimerTextPaused,
                        ]}
                      >
                        {formatearTiempo(segundosTranscurridos)}
                      </Text>
                      {Boolean(estadoTimer?.pausado) && (
                        <View style={[styles.focusTimerStatusPill, styles.focusTimerStatusPillPaused]}>
                          <Text style={[styles.focusTimerStatusText, styles.focusTimerStatusTextPaused]}>
                            PAUSA
                          </Text>
                        </View>
                      )}
                    </Pressable>
                    <View style={styles.focusHeaderActions}>
                      {admiteAvisoEntrenamiento() && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Enviar instantánea al bloqueo"
                          onPress={async () => {
                            const resultado = await enviarAvisoEntrenamiento({
                              registroId: registro.id,
                              nombre: registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento',
                              tiempo: formatearTiempo(segundosTranscurridos),
                              completadas: totalSeriesCompletadas,
                              total: totalSeriesEnSesion,
                              pausado: Boolean(estadoTimer?.pausado),
                            });
                            mostrarMensaje('Aviso de entrenamiento', resultado === 'enviado'
                              ? 'Se envió una instantánea del progreso actual.'
                              : resultado === 'denegado' ? 'Revisa los permisos de notificaciones de RutinIA.'
                              : 'No se pudo enviar. En iPhone, instala RutinIA en la pantalla de inicio y revisa los permisos.');
                          }}
                          style={styles.focusTimerIconBtn}
                          hitSlop={6}
                        >
                          <Ionicons name="notifications-outline" size={15} color={noir.platinum} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={togglePausaTimer}
                        style={[
                          styles.focusTimerIconBtn,
                          estadoTimer?.pausado && styles.focusTimerIconBtnPaused,
                        ]}
                        hitSlop={6}
                        accessibilityLabel={estadoTimer?.pausado ? 'Reanudar sesión' : 'Pausar sesión'}
                      >
                        <Ionicons
                          name={estadoTimer?.pausado ? 'play' : 'pause'}
                          size={14}
                          color={estadoTimer?.pausado ? noir.champagne : noir.platinum}
                        />
                      </Pressable>
                      <Pressable
                        onPress={abrirResumenConfirmacion}
                        style={styles.focusTerminarBtn}
                        hitSlop={6}
                        accessibilityLabel="Terminar entrenamiento"
                      >
                        <Ionicons name="close" size={12} color="#F7B6C1" />
                        <Text style={styles.focusTerminarBtnText}>Terminar</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.focusContextStrip}>
                    <View style={styles.focusContextLeft}>
                      {Boolean(registro.plan_nombre || registro.planes_entrenamiento?.nombre) && (
                        <View style={styles.focusPlanRow}>
                          <View style={styles.focusPlanDot} />
                          <Text style={styles.focusPlanText} numberOfLines={1}>
                            {registro.plan_nombre || registro.planes_entrenamiento?.nombre}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.focusRoutineTitle} numberOfLines={1}>
                        {registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento libre'}
                      </Text>
                    </View>
                    <View style={styles.focusDayPill}>
                      <Ionicons name="calendar-outline" size={11} color={noir.muted} />
                      <Text style={styles.focusDayText} numberOfLines={1}>
                        {nombreDia(fecha)}
                      </Text>
                    </View>
                  </View>

                  {/* Barra de progreso estética global de la sesión */}
                  <View
                    style={styles.focusProgressWrap}
                    accessibilityRole="progressbar"
                    accessibilityValue={{
                      min: 0,
                      max: 100,
                      now:
                        totalSeriesEnSesion > 0
                          ? Math.min(100, Math.round((totalSeriesCompletadas / totalSeriesEnSesion) * 100))
                          : 0,
                    }}
                  >
                    <View style={styles.focusProgressTrack}>
                      {(() => {
                        const pct =
                          totalSeriesEnSesion > 0
                            ? Math.min(100, Math.round((totalSeriesCompletadas / totalSeriesEnSesion) * 100))
                            : 0;
                        if (pct <= 0) return null;
                        return (
                          <View style={[styles.focusProgressFillWrap, { width: `${pct}%` }]}>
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
                          </View>
                        );
                      })()}
                    </View>
                  </View>
                </View>
                {/* Contenido Scrollable del Ejercicio Activo (incluye carrusel compacto para ocultarse al bajar) */}
                <ScrollView
                  ref={scrollRef}
                  scrollEnabled={!carruselArrastrando}
                  contentContainerStyle={{
                    paddingHorizontal: gutter,
                    paddingBottom: scrollBottomPad + 40,
                    gap: 12,
                  }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  scrollEventThrottle={16}
                  onScroll={(event) => {
                    scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
                  }}
                >
                  <CarruselEjerciciosEncabezado
                    ejercicios={itemsCarrusel}
                    activoIndex={indexValido}
                    onSelectEjercicio={seleccionarEjercicioActivo}
                    onReordenar={moverEjercicio}
                    onDragStart={() => setFocusTeclado(null)}
                    onDragStateChange={setCarruselArrastrando}
                    deshabilitado={esModoResumen}
                    onAddEjercicio={!esModoResumen ? () => setAlcanceAgregar({ modo: 'solo_hoy', posicion: 'despues' }) : undefined}
                  />
                  {Boolean(ejActivo) && (
                    <>
                      {/* Hero con Animación Anatómica y Píldoras de Acción */}
                      <HeroEjercicioActivo
                        nombreEjercicio={ejActivo.nombre}
                        esCardio={esCardioActivo}
                        totalSeries={ejActivo.series.length}
                        seriesCompletadas={seriesCompletadasActivo}
                        objetivoTexto={
                          !esCardioActivo && ejActivo.series[0]?.reps
                            ? `${ejActivo.series[0].reps} reps`
                            : undefined
                        }
                        nombrePlan={
                          registro.plan_nombre ||
                          registro.planes_entrenamiento?.nombre ||
                          'Sesión de hoy'
                        }
                        indiceEjercicio={indexValido}
                        totalEjercicios={ejerciciosState.length}
                        onVerPrevia={() => abrirPrevia(indexValido)}
                        onReemplazar={() => abrirReemplazo(indexValido)}
                        onOpciones={() => {
                          setEjercicioMenu(indexValido);
                        }}
                      />
                      {/* Tabla de Series de Alto Rendimiento */}
                      <TablaSeriesFocus
                        ejIdx={indexValido}
                        series={seriesFocus}
                        esUnilateral={ejActivo.esUnilateral}
                        esCardio={esCardioActivo}
                        modoTiempo={modoTiempoActivo}
                        modoMetricaCardio={modoMetricaActivo}
                        onCambiarModoTiempo={(modoTiempo) => cambiarModoCardio({ modoTiempo })}
                        onCambiarModoMetricaCardio={(modoMetricaCardio) => cambiarModoCardio({ modoMetricaCardio })}
                        nombreEjercicio={ejActivo.nombre}
                        focusCampoActivo={
                          focusTeclado && focusTeclado.ejIdx === indexValido
                            ? {
                                sIdx: focusTeclado.sIdx,
                                campo: focusTeclado.campo === 'peso' ? 'kg' : (focusTeclado.campo as any),
                                dropIdx: focusTeclado.dropIdx,
                              }
                            : null
                        }
                        onFocusCampo={(sIdx, campo, dropIdx) => {
                          // Si venía abierto el teclado nativo (p. ej. notas), lo
                          // cerramos para dejar sitio al teclado de entrenamiento.
                          Keyboard.dismiss();
                          const campoTeclado = campo === 'kg' ? 'peso' : campo;
                          setFocusTeclado({
                            ejIdx: indexValido,
                            sIdx,
                            campo: campoTeclado as any,
                            dropIdx,
                          });
                        }}
                        registrarNodoFoco={registrarNodoFoco}
                        onToggleCompletado={(sIdx) => {
                          toggleCompletarSerie(indexValido, sIdx);
                        }}
                        onAnadirSerie={() => {
                          agregarSerieAEjercicio(indexValido);
                        }}
                        onEliminarSerie={(sIdx) => {
                          eliminarSerieConDeshacer(indexValido, sIdx);
                        }}
                        modoKg={modoKgActivo}
                        modoReps={modoRepsActivo}
                        resumenEquipo={resumenEquipoActivo}
                        onConfigurarCarga={() => setConfiguracionCargaModal({ ejIdx: indexValido })}
                        onCambiarModoKg={aplicarModoCarga}
                        onCambiarModoReps={aplicarModoReps}
                        onActualizarSerie={(sIdx, patch) => {
                          setEjerciciosState((prev) => {
                            const next = prev.map((ej, i) => {
                              if (i !== indexValido) return ej;
                              return {
                                ...ej,
                                series: ej.series.map((s, sj) => {
                                  if (sj !== sIdx) return s;
                                  const actualizado = { ...s };
                                  if (patch.drops) {
                                    actualizado.esDropset = patch.drops.length > 0;
                                    actualizado.drops = patch.drops.map((d) => ({
                                      orden: d.orden,
                                      kg: d.peso,
                                      reps: d.reps,
                                      rir: d.rir || '',
                                    }));
                                  }
                                  if (patch.repsParciales !== undefined) {
                                    const repsParciales = patch.repsParciales ?? 0;
                                    actualizado.tieneParciales = repsParciales > 0;
                                    actualizado.repsParciales = repsParciales;
                                  }
                                  if (patch.tipo !== undefined) actualizado.tipo = patch.tipo;
                                  if (patch.estado !== undefined) actualizado.estado = patch.estado;
                                  if ('esRestPause' in patch) actualizado.esRestPause = Boolean(patch.esRestPause);
                                  if ('repsMin' in patch) actualizado.repsMin = patch.repsMin;
                                  if ('repsMax' in patch) actualizado.repsMax = patch.repsMax;
                                  if (patch.completado !== undefined) actualizado.completado = patch.completado;
                                  if (patch.rir !== undefined) actualizado.rir = patch.rir;
                                  for (const campo of ['tiempoCardio', 'velocidad', 'distancia', 'ritmo', 'nivelCardio', 'intensidad'] as const) {
                                    if (patch[campo] !== undefined) actualizado[campo] = patch[campo];
                                  }
                                  return actualizado;
                                }),
                              };
                            });
                            guardarDraftAuto(next);
                            return next;
                          });
                        }}
                      />
                      {/* Tarjeta Dinámica de Nota del Ejercicio Activo */}
                      <View style={styles.focusNotesCard}>
                        <LinearGradient
                          colors={['rgba(92, 200, 255, 0.10)', 'rgba(92, 200, 255, 0.0)']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.focusNotesGlow}
                          pointerEvents="none"
                        />
                        <View style={styles.focusNotesHeader}>
                          <View style={styles.focusNotesIcon}>
                            <Ionicons name="create-outline" size={15} color={noir.info} />
                          </View>
                          <View style={styles.focusNotesHeaderText}>
                            <Text style={styles.focusNotesKicker}>NOTA DEL EJERCICIO</Text>
                            <Text style={styles.focusNotesExerciseTitle} numberOfLines={1}>
                              {parsearEjercicioInfo({ nombre: ejActivo.nombre }).nombreLimpio}
                            </Text>
                          </View>
                          <View style={styles.focusNotesBadge}>
                            <Text style={styles.focusNotesBadgeText}>OPCIONAL</Text>
                          </View>
                        </View>
                        <View
                          style={[
                            styles.focusNotesInputWrap,
                            notaEnfocada && styles.focusNotesInputWrapFocused,
                          ]}
                        >
                          <TextInput
                            placeholder="Técnica, cargas, sensaciones u observaciones…"
                            placeholderTextColor="rgba(152, 161, 175, 0.52)"
                            multiline
                            value={ejActivo.notaEjercicio || ''}
                            onFocus={() => {
                              setFocusTeclado(null);
                              setNotaEnfocada(true);
                            }}
                            onBlur={() => setNotaEnfocada(false)}
                            onChangeText={(texto) => cambiarNotaEjercicioActivo(indexValido, texto)}
                            editable={!esModoResumen}
                            inputMode="text"
                            keyboardType="default"
                            autoCapitalize="sentences"
                            autoCorrect={true}
                            textAlignVertical="top"
                            style={styles.focusNotesInput}
                          />
                        </View>
                        <View style={styles.focusNotesSensationBlock}>
                          <Text style={styles.focusNotesSensationLabel}>SENSACIÓN DE HOY</Text>
                          <View style={styles.focusNotesChipsRow}>
                            {SENSACIONES_EJERCICIO.map(({ emoji, etiqueta }) => {
                              const activo = (ejActivo.notaEjercicio || '')
                                .toLowerCase()
                                .includes(etiqueta.toLowerCase());
                              return (
                                <Pressable
                                  key={etiqueta}
                                  onPress={() => alternarSensacionEjercicio(indexValido, etiqueta)}
                                  disabled={esModoResumen}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: activo }}
                                  style={({ pressed }) => [
                                    styles.focusNotesChip,
                                    activo && styles.focusNotesChipActivo,
                                    pressed && { opacity: 0.78 },
                                  ]}
                                >
                                  <Text style={styles.focusNotesChipEmoji}>{emoji}</Text>
                                  <Text
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.82}
                                    style={[
                                      styles.focusNotesChipText,
                                      activo && styles.focusNotesChipTextActivo,
                                    ]}
                                  >
                                    {etiqueta}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      </View>
                    </>
                  )}
                </ScrollView>
                {/* DOCK FIJO: única acción LiquidMetal de la pantalla */}
                {!focusTeclado && !isKeyboardVisible && (
                  <View
                    style={[
                      styles.focusDockWrap,
                      {
                        paddingHorizontal: gutter,
                        paddingBottom: Math.max(barBottomPadding, 10),
                      },
                    ]}
                    pointerEvents="box-none"
                  >
                    <View style={styles.focusDockNote}>
                      <View style={styles.focusDockDot} />
                      <Text style={styles.focusDockNoteText} numberOfLines={1}>
                        {indiceSerieDock !== null
                          ? `Serie ${indiceSerieDock + 1} de ${totalSeriesActivo} · ${seriesCompletadasActivo}/${totalSeriesActivo} completadas`
                          : todasCompletadasActivo
                          ? 'Ejercicio completado · listo para el siguiente'
                          : 'Sesión lista para guardar'}
                      </Text>
                    </View>
                    <BotonMetalLiquido
                      titulo={
                        indiceSerieDock !== null
                          ? `Completar serie ${indiceSerieDock + 1}`
                          : siguienteEjercicioIdx !== null
                          ? 'Siguiente ejercicio'
                          : 'Ver resumen'
                      }
                      icon={
                        <Ionicons
                          name={
                            indiceSerieDock !== null
                              ? 'checkmark'
                              : siguienteEjercicioIdx !== null
                              ? 'arrow-forward'
                              : 'flag'
                          }
                          size={16}
                          color={
                            indiceSerieDock !== null ? noir.mint : noir.info
                          }
                        />
                      }
                      onPress={() => {
                        if (indiceSerieDock !== null) {
                          toggleCompletarSerie(indexValido, indiceSerieDock);
                        } else if (siguienteEjercicioIdx !== null) {
                          seleccionarEjercicioActivo(siguienteEjercicioIdx);
                        } else {
                          abrirResumenConfirmacion();
                        }
                      }}
                      tamano="lg"
                      height={isLandscape ? 48 : 56}
                      activo={visible}
                      accessibilityLabel={
                        indiceSerieDock !== null
                          ? `Completar serie ${indiceSerieDock + 1}`
                          : siguienteEjercicioIdx !== null
                          ? 'Ir al siguiente ejercicio'
                          : 'Ver resumen del entrenamiento'
                      }
                      style={{ alignSelf: 'stretch' }}
                    />
                  </View>
                )}
                {/* TECLADO INTELIGENTE DE ENTRENAMIENTO */}
                {focusTeclado && (
                  <TecladoEntrenamientoInteligente
                    key={`${focusTeclado.ejIdx}-${focusTeclado.sIdx}-${focusTeclado.campo}-${focusTeclado.dropIdx ?? 'base'}-${modoRepsActivo}`}
                    visible={Boolean(focusTeclado)}
                    modo={focusTeclado.campo}
                    esCardio={detectarCardio(ejerciciosState[focusTeclado.ejIdx]?.nombre || '', ejerciciosState[focusTeclado.ejIdx]?.esCardio)}
                    modoTiempo={ejerciciosState[focusTeclado.ejIdx]?.modoTiempo || 'min'}
                    modoMetricaCardio={ejerciciosState[focusTeclado.ejIdx]?.modoMetricaCardio || 'velocidad'}
                    valorActual={obtenerValorActualTeclado()}
                    nombreEjercicio={
                      parsearEjercicioInfo({ nombre: ejerciciosState[focusTeclado.ejIdx]?.nombre || '' }).nombreLimpio
                    }
                    serieNumero={focusTeclado.sIdx + 1}
                    esUnilateral={Boolean(ejerciciosState[focusTeclado.ejIdx]?.esUnilateral)}
                    lado={
                      focusTeclado.campo === 'peso' || focusTeclado.campo === 'reps'
                        ? 'D'
                        : focusTeclado.campo === 'pesoI' || focusTeclado.campo === 'repsI'
                        ? 'I'
                        : undefined
                    }
                    pesoPara1RM={
                      focusTeclado.campo === 'pesoI'
                        ? ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.pesoI ||
                          ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.peso
                        : ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.peso
                    }
                    repsPara1RM={
                      focusTeclado.campo === 'repsI'
                        ? ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.repsI ||
                          ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.reps
                        : ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.reps
                    }
                    repsMin={ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.repsMin}
                    repsMax={ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.repsMax}
                    modoReps={modoRepsActivo}
                    onChangeRango={actualizarRangoDesdeTeclado}
                    estadoSerie={ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.estado || 'normal'}
                    valorPrevioSugerido={obtenerValorPrevioSugerido()}
                    carga={focusTeclado.campo === 'pesoI' ? ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.cargaI : ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]?.carga}
                    tipoCarga={resolverModoCargaEjercicio(ejerciciosState[focusTeclado.ejIdx] || ejActivo)}
                    preferenciaCarga={preferenciasCarga[normalizarNombreParaPreferencia(ejerciciosState[focusTeclado.ejIdx]?.nombre || '')] || PREFERENCIA_CARGA_POR_DEFECTO}
                    onChangeCarga={actualizarCargaDesdeTeclado}
                    onChangeValor={actualizarValorDesdeTeclado}
                    onNext={avanzarCampoTeclado}
                    onCompletarSerie={completarSerieDesdeTeclado}
                    onClose={() => setFocusTeclado(null)}
                    onMedirAltura={setAltoTecladoEntrenamiento}
                  />
                )}
              </View>
            )}
          </View>
          )}
        </FondoPantalla>
      </KeyboardAvoidingView>
      {/* MODAL DE RESUMEN Y CONFIRMACIÓN */}
      {resumenVisible && !mostrarCarga && (
        <ResumenEntrenamientoModal
          visible={resumenVisible}
          nombreRutina={registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento del Día'}
          fechaTexto={nombreDia(fecha)}
          segundosTranscurridos={segundosTranscurridos}
          totalSeriesEnSesion={totalSeriesEnSesion}
          totalSeriesCompletadas={totalSeriesCompletadas}
          totalSeriesNoHechas={totalSeriesNoHechas}
          volumenTotalKg={volumenTotalKg}
          ejerciciosResumen={ejerciciosResumen}
          notasSesion={notasSesion}
          onChangeNotasSesion={cambiarNotasSesion}
          guardando={guardando}
          onClose={volverAEditarDesdeResumen}
          onConfirmarGuardar={guardarSesionFinal}
          onDescartarSesion={descartarSesion}
          esSoloLectura={esModoResumen}
          onGuardarEdiciones={guardarEdicionesResumen}
        />
      )}
      {/* ALCANCE Y POSICIÓN PARA AÑADIR UN BLOQUE */}
      <Modal visible={alcanceAgregar !== null} transparent animationType="fade" onRequestClose={() => setAlcanceAgregar(null)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setAlcanceAgregar(null)}>
          <Pressable style={styles.sheetContent} onPress={(event) => event.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Añadir ejercicio</Text>
            <Text style={styles.sheetSubtitle}>Elige dónde guardarlo y su posición en la sesión.</Text>
            {(['solo_hoy', 'rutina'] as const).map((modo) => (
              <Pressable key={modo} onPress={() => setAlcanceAgregar((prev) => prev ? { ...prev, modo } : prev)} style={[styles.sheetOption, alcanceAgregar?.modo === modo && { borderColor: noir.info }]}>
                <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.13)' }]}><Ionicons name={modo === 'solo_hoy' ? 'today-outline' : 'repeat-outline'} size={18} color={noir.info} /></View>
                <View style={{ flex: 1 }}><Text style={styles.sheetOptionText}>{modo === 'solo_hoy' ? 'Solo esta sesión' : 'Guardar también en la rutina'}</Text></View>
                {alcanceAgregar?.modo === modo && <Ionicons name="checkmark-circle" size={17} color={noir.mint} />}
              </Pressable>
            ))}
            <Text style={[styles.sheetSubtitle, { marginTop: 4 }]}>POSICIÓN</Text>
            {(['final', 'despues'] as const).map((posicion) => (
              <Pressable key={posicion} onPress={() => setAlcanceAgregar((prev) => prev ? { ...prev, posicion } : prev)} style={[styles.sheetOption, alcanceAgregar?.posicion === posicion && { borderColor: noir.info }]}>
                <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(63, 242, 176, 0.1)' }]}><Ionicons name={posicion === 'final' ? 'arrow-down' : 'arrow-forward'} size={17} color={noir.mint} /></View>
                <View style={{ flex: 1 }}><Text style={styles.sheetOptionText}>{posicion === 'final' ? 'Al final' : `Después del ejercicio ${indexValido + 1}`}</Text></View>
                {alcanceAgregar?.posicion === posicion && <Ionicons name="checkmark-circle" size={17} color={noir.mint} />}
              </Pressable>
            ))}
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setAlcanceAgregar(null)} style={styles.dialogBtnSecondary}><Text style={styles.dialogBtnSecondaryText}>Cancelar</Text></Pressable>
              <Pressable onPress={() => {
                if (!alcanceAgregar) return;
                const posicion = alcanceAgregar.posicion === 'final' ? ejerciciosState.length : indexValido + 1;
                const modo = alcanceAgregar.modo;
                setAlcanceAgregar(null);
                setTimeout(() => setSelectorIntercambio({ ejIdx: indexValido, modo, accion: 'agregar', posicion }), 160);
              }} style={styles.dialogBtnPrimary}><Text style={styles.dialogBtnPrimaryText}>Elegir ejercicio</Text></Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {/* MODAL / SHEET: BIBLIOTECA COMPLETA PARA REEMPLAZAR O AÑADIR */}
      {selectorIntercambio && (
        <SelectorBibliotecaModal
          visible
          incrustado
          atrasRef={selectorAtrasRef}
          onClose={cerrarSelectorIntercambio}
          titulo={selectorIntercambio.accion === 'agregar' ? 'Añadir ejercicio' : 'Reemplazar ejercicio'}
          subtitulo={
            selectorIntercambio.accion === 'agregar'
              ? selectorIntercambio.modo === 'solo_hoy'
                ? 'Solo esta sesión · elige un ejercicio para añadir'
                : 'Guardar también en la rutina · elige un ejercicio para añadir'
              : selectorIntercambio.modo === 'solo_hoy'
              ? 'Solo por esta sesión · elige cualquier ejercicio de la biblioteca completa'
              : 'Cambio permanente en la rutina · elige cualquier ejercicio de la biblioteca completa'
          }
          onSeleccionar={(seleccionado) => {
            const pendiente = selectorIntercambio;
            cerrarSelectorIntercambio();
            if (pendiente.accion === 'agregar') {
              void agregarEjercicioASesion(seleccionado.nombre, pendiente.modo, pendiente.posicion ?? ejerciciosState.length);
            } else {
              void aplicarIntercambioEjercicio(pendiente.ejIdx, seleccionado.nombre, pendiente.modo);
            }
          }}
        />
      )}
      {/* MODAL / SHEET: OPCIONES DE LA SERIE */}
      <Modal
        visible={serieMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSerieMenu(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setSerieMenu(null)}>
          <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            {serieMenu && ejerciciosState[serieMenu.ejIdx]?.series[serieMenu.sIdx] && (() => {
              const currentSerie = ejerciciosState[serieMenu.ejIdx].series[serieMenu.sIdx];
              return (
                <View style={{ gap: 10 }}>
                  <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: colores.borde }}>
                    <Text style={styles.sheetTitle}>
                      Opciones Serie #{serieMenu.sIdx + 1}
                    </Text>
                    <Text style={styles.sheetSubtitle}>
                      {ejerciciosState[serieMenu.ejIdx].nombre}
                    </Text>
                  </View>
                  {/* Configuración de Reps Parciales */}
                  <View style={styles.sheetConfigBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                        <Ionicons name="flash" size={18} color="#F59E0B" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>
                          {currentSerie.tieneParciales
                            ? `Reps Parciales: +${currentSerie.repsParciales || 3}p`
                            : 'Activar reps parciales (+p)'}
                        </Text>
                        <Text style={styles.sheetOptionSubtext}>
                          {currentSerie.tieneParciales ? 'Ajusta la cifra tras el fallo muscular' : 'Repeticiones extras tras el fallo'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          const activando = !currentSerie.tieneParciales;
                          toggleRepsParciales(serieMenu.ejIdx, serieMenu.sIdx);
                          if (activando) {
                            setFocusTeclado({ ejIdx: serieMenu.ejIdx, sIdx: serieMenu.sIdx, campo: 'parciales' });
                            setSerieMenu(null);
                          }
                        }}
                        style={[
                          styles.switchBadgeMini,
                          currentSerie.tieneParciales ? styles.switchBadgeMiniActivo : styles.switchBadgeMiniInactivo,
                        ]}
                      >
                        <Text style={[
                          styles.switchBadgeMiniText,
                          currentSerie.tieneParciales && { color: '#F59E0B' },
                        ]}>
                          {currentSerie.tieneParciales ? 'QUITAR' : 'ACTIVAR'}
                        </Text>
                      </Pressable>
                    </View>
                    {Boolean(currentSerie.tieneParciales) && (
                      <View style={styles.sheetConfigRow}>
                        <View style={styles.sheetStepperContainer}>
                          <Pressable
                            onPress={() => {
                              const actual = currentSerie.repsParciales || 3;
                              toggleRepsParciales(serieMenu.ejIdx, serieMenu.sIdx, Math.max(1, actual - 1));
                            }}
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="remove" size={16} color="#FFFFFF" />
                          </Pressable>
                          <Text style={styles.stepperValText}>+{currentSerie.repsParciales || 3}p</Text>
                          <Pressable
                            onPress={() => {
                              const actual = currentSerie.repsParciales || 3;
                              toggleRepsParciales(serieMenu.ejIdx, serieMenu.sIdx, actual + 1);
                            }}
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="add" size={16} color="#FFFFFF" />
                          </Pressable>
                        </View>
                        <View style={styles.quickChipsRow}>
                          {[1, 2, 3, 4, 5].map((num) => (
                            <Pressable
                              key={num}
                              onPress={() => {
                                toggleRepsParciales(serieMenu.ejIdx, serieMenu.sIdx, num);
                              }}
                              style={[
                                styles.quickChip,
                                currentSerie.repsParciales === num && styles.quickChipActivo,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.quickChipText,
                                  currentSerie.repsParciales === num && styles.quickChipTextActivo,
                                ]}
                              >
                                +{num}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                  {/* Toggle Dropset */}
                  <Pressable
                    onPress={() => {
                      toggleDropset(serieMenu.ejIdx, serieMenu.sIdx);
                      setSerieMenu(null);
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}>
                      <Ionicons name="arrow-down-circle" size={18} color="#38BDF8" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>
                        {currentSerie.esDropset ? 'Desactivar dropset' : 'Activar dropset'}
                      </Text>
                      <Text style={styles.sheetOptionSubtext}>
                        {currentSerie.esDropset ? 'Eliminar series descendentes' : 'Añadir sub-series con -20% peso'}
                      </Text>
                    </View>
                    <Ionicons
                      name={currentSerie.esDropset ? "checkmark-circle" : "ellipse-outline"}
                      size={22}
                      color={currentSerie.esDropset ? "#38BDF8" : colores.suave}
                    />
                  </Pressable>
                  {/* Duplicar Serie */}
                  <Pressable
                    onPress={() => {
                      duplicarSerie(serieMenu.ejIdx, serieMenu.sIdx);
                      setSerieMenu(null);
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: colores.primarioSuave }]}>
                      <Ionicons name="copy-outline" size={18} color={colores.primarioHover} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Duplicar serie</Text>
                      <Text style={styles.sheetOptionSubtext}>Crear una serie idéntica debajo</Text>
                    </View>
                  </Pressable>
                  {/* Eliminar Serie */}
                  <Pressable
                    onPress={() => {
                      const { ejIdx, sIdx } = serieMenu;
                      setSerieMenu(null);
                      eliminarSerieConDeshacer(ejIdx, sIdx);
                    }}
                    style={[styles.sheetOption, styles.sheetOptionDanger]}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                      <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sheetOptionText, { color: '#EF4444' }]}>Eliminar serie</Text>
                      <Text style={styles.sheetOptionSubtext}>Podrás deshacer durante 6 segundos</Text>
                    </View>
                  </Pressable>
                </View>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>
      {/* MODAL / SHEET: OPCIONES DEL EJERCICIO */}
      <Modal
        visible={ejercicioMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEjercicioMenu(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setEjercicioMenu(null)}>
          <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            {ejercicioMenu !== null && ejerciciosState[ejercicioMenu] && (() => {
              const ej = ejerciciosState[ejercicioMenu];
              const idxMenu = ejercicioMenu;
              const prefMenu = obtenerPreferenciaEjercicio(ej);
              return (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: colores.borde }}>
                    <Text style={styles.sheetTitle}>
                      {ej.nombre}
                    </Text>
                    <Text style={styles.sheetSubtitle}>
                      {detectarCardio(ej.nombre, ej.esCardio) ? '3 acciones' : '5 acciones'} · {ej.series.length}{' '}
                      {detectarCardio(ej.nombre, ej.esCardio)
                        ? ej.series.length === 1
                          ? 'split registrado'
                          : 'splits registrados'
                        : ej.series.length === 1
                        ? 'serie registrada'
                        : 'series registradas'}
                    </Text>
                  </View>

                  {!detectarCardio(ej.nombre, ej.esCardio) && (
                    <>
                      {/* 1. Modificar modalidad: Bilateral / Unilateral D/I */}
                      <View style={styles.sheetOption}>
                        <View
                          style={[
                            styles.sheetIconBox,
                            {
                              backgroundColor: ej.esUnilateral
                                ? 'rgba(63, 242, 176, 0.14)'
                                : 'rgba(92, 200, 255, 0.13)',
                            },
                          ]}
                        >
                          <Ionicons
                            name={ej.esUnilateral ? 'hand-left-outline' : 'body-outline'}
                            size={18}
                            color={ej.esUnilateral ? noir.mint : noir.info}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sheetOptionText}>Modalidad</Text>
                          <Text style={styles.sheetOptionSubtext}>
                            {ej.esUnilateral ? 'Lado derecho (D) e izquierdo (I)' : 'Ejecución estándar bilateral'}
                          </Text>
                        </View>
                        <View style={styles.sheetModeSegment}>
                          <Pressable
                            onPress={() => establecerUnilateralEjercicio(idxMenu, false)}
                            style={[
                              styles.sheetModePill,
                              !ej.esUnilateral && styles.sheetModePillActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: !ej.esUnilateral }}
                          >
                            <Text
                              style={[
                                styles.sheetModePillText,
                                !ej.esUnilateral && styles.sheetModePillTextActive,
                              ]}
                            >
                              Bilateral
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => establecerUnilateralEjercicio(idxMenu, true)}
                            style={[
                              styles.sheetModePill,
                              ej.esUnilateral && styles.sheetModePillActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: ej.esUnilateral }}
                          >
                            <Text
                              style={[
                                styles.sheetModePillText,
                                ej.esUnilateral && styles.sheetModePillTextActive,
                              ]}
                            >
                              Unilateral
                            </Text>
                          </Pressable>
                        </View>
                      </View>

                      {/* 2. Seleccionar peso por placa */}
                      <Pressable
                        onPress={() => {
                          setEjercicioMenu(null);
                          setTimeout(() => {
                            setConfiguracionCargaModal({ ejIdx: idxMenu, tipo: 'placas' });
                          }, 150);
                        }}
                        style={styles.sheetOption}
                      >
                        <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(179, 148, 255, 0.14)' }]}>
                          <Ionicons name="albums-outline" size={18} color="#B394FF" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sheetOptionText}>Peso por placa</Text>
                          <Text style={styles.sheetOptionSubtext}>
                            Define la equivalencia en kg de cada placa
                          </Text>
                        </View>
                        <View style={styles.sheetPlateBadge}>
                          <Text style={styles.sheetPlateBadgeText}>
                            {prefMenu.kgPorPlaca ? `${prefMenu.kgPorPlaca} kg` : 'Configurar'}
                          </Text>
                        </View>
                      </Pressable>
                    </>
                  )}

                  {/* Previa / Historial */}
                  <Pressable
                    onPress={() => {
                      setEjercicioMenu(null);
                      setTimeout(() => {
                        abrirPrevia(idxMenu);
                      }, 160);
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(63, 242, 176, 0.12)' }]}>
                      <Ionicons name="analytics-outline" size={18} color={noir.mint} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Previa</Text>
                      <Text style={styles.sheetOptionSubtext}>Historial completo, récords y evolución</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setEjercicioMenu(null);
                      abrirReemplazo(idxMenu);
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.13)' }]}>
                      <Ionicons name="swap-horizontal" size={18} color="#B394FF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Reemplazar</Text>
                      <Text style={styles.sheetOptionSubtext}>Por esta sesión o permanente · biblioteca completa</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>
                  {/* Eliminar Ejercicio */}
                  <Pressable
                    onPress={() => {
                      setEjercicioMenu(null);
                      setTimeout(() => {
                        eliminarEjercicioDeSesion(idxMenu);
                      }, 150);
                    }}
                    style={[styles.sheetOption, styles.sheetOptionDanger]}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                      <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sheetOptionText, { color: '#EF4444' }]}>Eliminar Ejercicio</Text>
                      <Text style={styles.sheetOptionSubtext}>Quitar de esta sesión de entrenamiento</Text>
                    </View>
                  </Pressable>
                </ScrollView>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>
      {ejercicioConfig && (
        <ConfiguracionCargaEjercicioModal
          visible
          nombreEjercicio={ejercicioConfig.nombre}
          tipo={tipoConfig}
          preferencia={obtenerPreferenciaEjercicio(ejercicioConfig)}
          onClose={() => setConfiguracionCargaModal(null)}
          onGuardar={(preferencia) => {
            const idx = configuracionCargaModal?.ejIdx ?? null;
            const actual = idx !== null ? ejerciciosState[idx] : null;
            if (idx === null || !actual) return;
            const normalizada = { ...normalizarPreferenciaCarga(preferencia), tipo: tipoConfig };
            guardarPreferenciaCarga(actual.nombre, normalizada).catch(() => undefined);
            setPreferenciasCarga((prev) => ({ ...prev, [normalizarNombreParaPreferencia(actual.nombre)]: normalizada }));
            const cambioAPlacas = tipoConfig === 'placas' && resolverModoCargaEjercicio(actual) !== 'placas';
            setEjerciciosState((prev) => {
              const next = prev.map((item, i) => {
                if (i !== idx) return item;
                return {
                  ...item,
                  modoKg: tipoConfig,
                  series: item.series.map((serie) => {
                    const principal = cambioAPlacas
                      ? convertirCargaAModo(serie.carga, 'placas', serie.peso, normalizada)
                      : recalcularPesoDeCarga(serie.carga, normalizada, serie.peso);
                    if (!item.esUnilateral) {
                      return { ...serie, carga: principal.carga, peso: principal.peso };
                    }
                    const pesoIRef = serie.pesoI !== undefined && serie.pesoI !== '' ? serie.pesoI : serie.peso;
                    const izquierdo = cambioAPlacas
                      ? convertirCargaAModo(serie.cargaI, 'placas', pesoIRef, normalizada)
                      : recalcularPesoDeCarga(serie.cargaI, normalizada, pesoIRef);
                    return {
                      ...serie,
                      carga: principal.carga,
                      peso: principal.peso,
                      cargaI: izquierdo.carga,
                      pesoI: izquierdo.peso,
                    };
                  }),
                };
              });
              guardarDraftAuto(next);
              return next;
            });
            setConfiguracionCargaModal(null);
            mostrarSnackbar('Ajustes de carga guardados.');
          }}
        />
      )}
      {/* MODAL / SHEET: ALCANCE DEL REEMPLAZO */}
      <Modal
        visible={reemplazoMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReemplazoMenu(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setReemplazoMenu(null)}
        >
          <Pressable
            style={styles.sheetContent}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            {reemplazoMenu !== null &&
              ejerciciosState[reemplazoMenu.ejIdx] &&
              (() => {
                const ej = ejerciciosState[reemplazoMenu.ejIdx];
                return (
                  <View style={{ gap: 10 }}>
                    <View
                      style={{
                        paddingBottom: 6,
                        borderBottomWidth: 1,
                        borderColor: colores.borde,
                      }}
                    >
                      <Text style={styles.sheetTitle}>Reemplazar ejercicio</Text>
                      <Text style={styles.sheetSubtitle} numberOfLines={1}>
                        {ej.nombre} · elige cómo aplicar el cambio
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => elegirModoReemplazo('solo_hoy')}
                      style={styles.sheetOption}
                    >
                      <View
                        style={[
                          styles.sheetIconBox,
                          { backgroundColor: 'rgba(92, 200, 255, 0.13)' },
                        ]}
                      >
                        <Ionicons
                          name="today-outline"
                          size={18}
                          color={noir.info}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>
                          Solo por esta sesión
                        </Text>
                        <Text style={styles.sheetOptionSubtext}>
                          El nuevo empieza sin series ni reps · podrás
                          deshacerlo
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color={noir.muted}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => elegirModoReemplazo('rutina')}
                      style={styles.sheetOption}
                    >
                      <View
                        style={[
                          styles.sheetIconBox,
                          { backgroundColor: 'rgba(179, 148, 255, 0.13)' },
                        ]}
                      >
                        <Ionicons
                          name="repeat"
                          size={18}
                          color={noir.lavender}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>
                          Permanente en la rutina
                        </Text>
                        <Text style={styles.sheetOptionSubtext}>
                          Hereda series, reps y peso · se usará en próximos días
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color={noir.muted}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => setReemplazoMenu(null)}
                      style={{ alignSelf: 'center', padding: 10 }}
                    >
                      <Text
                        style={{
                          color: noir.muted,
                          fontFamily: fuentes.bold,
                          fontSize: 12,
                        }}
                      >
                        Cancelar
                      </Text>
                    </Pressable>
                  </View>
                );
              })()}
          </Pressable>
        </Pressable>
      </Modal>
      {/* MODAL: HISTORIAL COMPLETO / EVOLUCIÓN DEL EJERCICIO */}
      {previaEjercicio && (
        <HistorialEjercicioModal
          visible
          nombreEjercicio={previaEjercicio.nombre}
          esCardio={detectarCardio(previaEjercicio.nombre, ejerciciosState[previaEjercicio.ejIdx]?.esCardio)}
          registroActualId={registro?.id}
          onClose={() => setPreviaEjercicio(null)}
          onUsarSesion={(sesion) => {
            aplicarSeriesHistorial(previaEjercicio.ejIdx, sesion);
          }}
        />
      )}
      {/* MODAL CONFIRMACIÓN: CAMBIO PERMANENTE EN RUTINA */}
      <Modal
        visible={confirmacionPermanente !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmacionPermanente(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setConfirmacionPermanente(null)}>
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
                <Ionicons name="repeat" size={20} color="#A855F7" />
              </View>
              <Text style={styles.dialogTitle}>¿Cambiar en la rutina?</Text>
            </View>
            <Text style={styles.dialogText}>
              Se reemplazará{' '}
              <Text style={{ fontFamily: fuentes.bold, color: colores.texto }}>
                &quot;{confirmacionPermanente?.nombreRutinaOriginal}&quot;
              </Text>{' '}
              por{' '}
              <Text style={{ fontFamily: fuentes.bold, color: colores.primarioHover }}>
                &quot;{confirmacionPermanente?.nuevoNombre}&quot;
              </Text>{' '}
              en la rutina base.{' '}
              {confirmacionPermanente?.nombreRutinaOriginal !==
              confirmacionPermanente?.nombreOriginal ? (
                <Text>
                  {`El cambio temporal "${confirmacionPermanente?.nombreOriginal}" desaparecerá de esta sesión.`}
                </Text>
              ) : (
                <Text>El original desaparecerá también de esta sesión y las próximas.</Text>
              )}
            </Text>
            {confirmacionPermanente && (
              <View style={styles.dialogInheritanceBox}>
                <Ionicons name="git-merge-outline" size={14} color={noir.lavender} />
                <Text style={styles.dialogInheritanceText}>
                  Heredará{' '}
                  <Text style={styles.dialogInheritanceStrong}>
                    {resumenHerenciaPermanente(confirmacionPermanente.ejercicioNuevo)}
                  </Text>
                  .
                </Text>
              </View>
            )}
            <Text style={styles.dialogSubtext}>
              Tendrás 6 segundos para deshacer la acción mediante la barra inferior.
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setConfirmacionPermanente(null)}
                style={styles.dialogBtnSecondary}
              >
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (confirmacionPermanente) {
                    consolidarCambioPermanente(confirmacionPermanente);
                    setConfirmacionPermanente(null);
                  }
                }}
                style={styles.dialogBtnPrimary}
              >
                <Text style={styles.dialogBtnPrimaryText}>Confirmar cambio</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {/* MODAL CONFIRMACIÓN: QUITAR EJERCICIO DE ESTA SESIÓN */}
      <Modal
        visible={confirmacionEliminarEjercicio !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmacionEliminarEjercicio(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setConfirmacionEliminarEjercicio(null)}>
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.16)' }]}>
                <Ionicons name="trash-outline" size={20} color="#EF4444" />
              </View>
              <Text style={styles.dialogTitle}>Quitar ejercicio de esta sesión</Text>
            </View>
            <Text style={styles.dialogText}>
              <Text style={{ fontFamily: fuentes.bold, color: colores.texto }}>
                &quot;{confirmacionEliminarEjercicio?.nombre}&quot;
              </Text>
              {'\n'}
              {confirmacionEliminarEjercicio?.mensaje}
            </Text>
            <Text style={styles.dialogSubtext}>
              Tendrás 6 segundos para deshacer mediante la barra inferior.
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setConfirmacionEliminarEjercicio(null)}
                style={styles.dialogBtnSecondary}
              >
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const pendiente = confirmacionEliminarEjercicio;
                  setConfirmacionEliminarEjercicio(null);
                  if (pendiente) {
                    quitarEjercicioYGuardar(pendiente.ejIdx);
                  }
                }}
                style={styles.dialogBtnDanger}
              >
                <Text style={styles.dialogBtnDangerText}>Quitar ejercicio</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {/* MODAL CONFIRMACIÓN: AÑADIR EJERCICIO DUPLICADO */}
      <Modal
        visible={confirmacionDuplicado !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmacionDuplicado(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setConfirmacionDuplicado(null)}>
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.15)' }]}>
                <Ionicons name="add-circle-outline" size={20} color={noir.info} />
              </View>
              <Text style={styles.dialogTitle}>Ejercicio ya presente</Text>
            </View>
            <Text style={styles.dialogText}>
              &quot;{confirmacionDuplicado?.nombre}&quot; ya aparece en esta sesión. ¿Quieres añadirlo como segundo bloque?
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setConfirmacionDuplicado(null)}
                style={styles.dialogBtnSecondary}
              >
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const pendiente = confirmacionDuplicado;
                  setConfirmacionDuplicado(null);
                  if (pendiente) {
                    void agregarEjercicioASesion(pendiente.nombre, pendiente.modo, pendiente.posicion, true);
                  }
                }}
                style={styles.dialogBtnPrimary}
              >
                <Text style={styles.dialogBtnPrimaryText}>Añadir bloque</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {/* SNACKBAR DESHACER (6 SEGUNDOS) */}
      {snackbar && (
        <View
          style={[
            styles.snackbarContainer,
            {
              bottom: barBottomPadding + (isLandscape ? 60 : 76),
              left: isLandscape || isTablet ? 'auto' : gutter,
              right: isLandscape || isTablet ? 'auto' : gutter,
              width: isLandscape || isTablet ? Math.min(width - gutter * 2, 600) : undefined,
              alignSelf: 'center',
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.snackbarText} numberOfLines={2}>
              {snackbar.mensaje}
            </Text>
          </View>
            {snackbar.onDeshacer && (
            <Pressable
              onPress={() => {
                const ejecutarAccion = snackbar.onDeshacer;
                setSnackbar(null);
                ejecutarAccion?.();
              }}
              style={styles.snackbarBtn}
              hitSlop={8}
            >
              <Text style={styles.snackbarBtnText}>{snackbar.textoAccion || 'DESHACER (6s)'}</Text>
            </Pressable>
          )}
        </View>
      )}
      </GestureHandlerRootView>
    </Modal>
  );
}
