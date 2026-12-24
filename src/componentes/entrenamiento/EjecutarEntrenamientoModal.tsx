import { styles } from './EjecutarEntrenamientoModal.estilos';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeInLeft,
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import { noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import { useKeepAwakeSesion } from '../../hooks/useKeepAwakeSesion';
import FondoPantalla from '../comunes/FondoPantalla';
import { BotonMetalLiquido } from '../efectos/BotonMetalLiquido';
import CarruselEjerciciosEncabezado from './CarruselEjerciciosEncabezado';
import HeroEjercicioActivo from './HeroEjercicioActivo';
import TablaSeriesFocus from './TablaSeriesFocus';
import HistorialEjercicioModal from './HistorialEjercicioModal';
import ResumenEntrenamientoModal from './ResumenEntrenamientoModal';
import type { EdicionResumen, EjercicioResumen } from './ResumenEntrenamientoModal';
import SelectorBibliotecaModal from '../biblioteca/SelectorBibliotecaModal';
import TecladoEntrenamientoInteligente from './TecladoEntrenamientoInteligente';
import ConfiguracionCargaEjercicioModal from './ConfiguracionCargaEjercicioModal';
import CronometroSesionHUD from './CronometroSesionHUD';
import BarraDescansoFlotante from './BarraDescansoFlotante';
import LobbyPreEntrenamiento from './LobbyPreEntrenamiento';
import TarjetaNotaEjercicio from './TarjetaNotaEjercicio';
import SheetsEntrenamiento from './SheetsEntrenamiento';
import ReordenarEjerciciosSheet from './ReordenarEjerciciosSheet';
import type {
  ConfirmacionPermanenteData,
  DropItemEjecucion,
  EjercicioState,
  FocusTeclado,
  HistoricoEjercicio,
  HistoricoMap,
  SerieEjecucion,
  SerieHistorica,
  SheetActivo,
} from './tiposEntrenamiento';
import {
  actualizarEjecucionEjercicio,
  actualizarEstadoRegistro,
  actualizarOrdenEjerciciosRegistro,
  crearEjercicioRegistroSesion,
  eliminarEjerciciosObsoletos,
  guardarNotaSesion,
  normalizarNombreEjercicio,
  obtenerHistorialEjercicio,
  obtenerHistorialPrevioEjercicio,
  obtenerHistorialPrevioRutina,
  persistirLoteEjerciciosSesion,
  sincronizarNotasEjercicios,
} from '../../servicios/registros';
import type { SesionHistorialEjercicio } from '../../servicios/registros';
import {
  actualizarModalidadEjercicioEnRutina,
  agregarEjercicioARutina,
  guardarOrdenEnRutina,
  reemplazarEjercicioEnRutina,
} from '../../servicios/rutinas';
import { emitirCambioDatos } from '../../utilidades/sincronizacion';
import { encolarSesionOffline, esErrorDeRed } from '../../utilidades/colaOfflineSesiones';
import { mostrarMensaje, seguro } from '../../utilidades/errores';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { ordenarPorOrdenSesion, reordenarEjercicios } from '../../utilidades/reordenar';
import { parsearNotaEjercicio, parsearNotasSesion } from '../../utilidades/notasSesion';
import { nombreDia } from '../../utilidades/fechas';
import { vibrarExito } from '../../utilidades/hapticos';
import { calcular1RMEstimado } from '../../utilidades/calculadoraFuerza';
import {
  CargaSerie,
  ModoMetricaCardio,
  ModoTiempoCardio,
  Registro,
  TipoCarga,
} from '../../tipos';
import {
  esEjercicioCardio,
  formatearNumeroCardio,
  intensidadANivelNumerico,
  parsearNumeroCardio,
  parsearTiempoAMinutos,
  resolverMedidasCardio,
} from '../../utilidades/cardio';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { calcularKgSugeridoDrop } from '../../constantes/entrenamiento';
import {
  PREFERENCIA_CARGA_POR_DEFECTO,
  calcularKgDesdeCarga,
  convertirCargaAModo,
  formatearPreviaSerie,
  guardarPreferenciaCarga,
  inferirTipoCargaDesdeSeries,
  leerPreferenciasCarga,
  normalizarNombreParaPreferencia,
  normalizarPreferenciaCarga,
  recalcularPesoDeCarga,
} from '../../utilidades/cargasEjercicio';
import {
  PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO,
  PreferenciasEntrenamientoUI,
  guardarPreferenciasEntrenamientoUI,
  leerPreferenciasEntrenamientoUI,
} from '../../utilidades/preferenciasEntrenamiento';
import {
  EstadoDescanso,
  ajustarEstadoDescanso,
  crearEstadoDescanso,
  inferirDescansoSugerido,
} from '../../utilidades/temporizadorDescanso';
import {
  EstadoTimer,
  alternarPausaTimer,
  calcularSegundosTranscurridos,
  obtenerOIniciarTimer,
} from '../../utilidades/temporizador';
import {
  emitirCambioSesionActiva,
  flushBorradorSesion,
  guardarBorradorSesion,
  limpiarSesionActiva,
  obtenerBorradorSesion,
} from '../../utilidades/sesionActiva';

export type { FocusTeclado, DropItemEjecucion, SerieEjecucion, EjercicioState };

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
      Boolean(
        s.tiempoCardio ||
          s.velocidad ||
          s.distancia ||
          s.ritmo ||
          s.nivelCardio ||
          s.intensidad
      ) ||
      (s.carga?.tipo === 'placas' && (s.carga.placas || 0) > 0) ||
      (s.cargaI?.tipo === 'placas' && (s.cargaI.placas || 0) > 0)
  );
}

function construirHistoricoDesdeSesion(
  sesion: SesionHistorialEjercicio
): HistoricoEjercicio {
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
        s.carga || (s.placasD > 0 ? { tipo: 'placas', placas: s.placasD } : undefined),
      cargaI:
        s.cargaI || (s.placasI > 0 ? { tipo: 'placas', placas: s.placasI } : undefined),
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

function campoMetricaCardio(
  modo?: ModoMetricaCardio
): 'velocidad' | 'distancia' | 'ritmo' | 'nivelCardio' {
  return modo === 'nivel' ? 'nivelCardio' : modo || 'velocidad';
}

function inferirModoCardio(
  serie?: Pick<SerieEjecucion, 'velocidad' | 'distancia' | 'ritmo' | 'nivelCardio'>
): ModoMetricaCardio {
  if (serie?.ritmo) return 'ritmo';
  if (serie?.distancia) return 'distancia';
  if (serie?.nivelCardio) return 'nivel';
  return 'velocidad';
}

function serializarSeries(ej: EjercicioState, ordenSesion: number): string {
  const esCardio = detectarCardio(ej.nombre, ej.esCardio);
  const esUni = !esCardio && Boolean(ej.esUnilateral);
  return JSON.stringify(
    ej.series.map((s) => {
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
        pesoI: esUni
          ? s.pesoI !== undefined && s.pesoI !== ''
            ? s.pesoI
            : s.peso || ''
          : '',
        repsI: esUni
          ? s.repsI !== undefined && s.repsI !== ''
            ? s.repsI
            : s.reps || ''
          : '',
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
        superserieGrupoId: ej.superserieGrupoId || null,
        ...(esCardio
          ? {
              esCardio: true,
              tiempo: s.tiempoCardio || '',
              velocidad: s.velocidad || '',
              distancia: s.distancia || '',
              ritmo: s.ritmo || '',
              nivelCardio: s.nivelCardio || '',
              intensidad: s.intensidad || '',
              modoTiempo: ej.modoTiempo || 'min',
              modoMetricaCardio: ej.modoMetricaCardio || 'velocidad',
            }
          : {}),
      };
    })
  );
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

function crearCargaInicial(
  preferencia: ReturnType<typeof normalizarPreferenciaCarga>
): CargaSerie | undefined {
  if (preferencia.tipo === 'placas') return { tipo: 'placas', placas: 0 };
  if (preferencia.tipo === 'discos_barra' || preferencia.tipo === 'discos_maquina') {
    return {
      tipo: preferencia.tipo,
      pesoBase:
        preferencia.tipo === 'discos_barra'
          ? preferencia.pesoBarra
          : preferencia.pesoBase,
      discosPorLado: [],
    };
  }
  return undefined;
}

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

function numeroONull(valor?: string): number | null {
  if (!valor) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/** Construye de forma síncrona el estado inicial desde el registro en memoria (apertura en 0 ms). */
function construirEjerciciosDesdeRegistro(
  registro: Registro,
  prefsLocales: Record<string, ReturnType<typeof normalizarPreferenciaCarga>>
): { ejercicios: EjercicioState[]; notasTexto: string } {
  const notaSesionGuardada = parsearNotasSesion(registro.notas);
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
  const notasTexto =
    notaSesionGuardada.nota ||
    (obsExistente ? obsExistente.nombre.replace('📌 [OBSERVACIONES] ', '').trim() : '');

  const ejsPure = ordenarPorOrdenSesion(
    (registro.ejercicios_registro || []).filter((e) => !e.nombre.startsWith('📌'))
  );

  const ejercicios: EjercicioState[] = ejsPure.map((e, ejIdx) => {
    const parsed = parsearEjercicioInfo(e);
    let cargasGuardadas: any[] = [];
    try {
      cargasGuardadas = JSON.parse((e as any).detalles_json || '[]');
    } catch {
      cargasGuardadas = [];
    }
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
    const tieneUniExplicitoJson = cargasGuardadas.some(
      (c) => typeof c?.esUnilateral === 'boolean'
    );
    const esUniEj =
      !esCardioEj &&
      (parsed.detallesSets.some((d) => Boolean(d.pesoI || d.repsI || d.placasI))
        ? true
        : tieneUniExplicitoJson
        ? Boolean(
            cargasGuardadas.find((c) => typeof c?.esUnilateral === 'boolean')?.esUnilateral
          )
        : parsed.esUnilateral
        ? true
        : typeof prefEj?.esUnilateral === 'boolean'
        ? prefEj.esUnilateral
        : false);

    const seriesArray: SerieEjecucion[] = Array.from({ length: numSeries }, (_, i) => {
      const sDetail = parsed.detallesSets[i];
      const detJson = cargasGuardadas[i] || {};
      let pesoStr = detJson.pesoD || sDetail?.pesoD || (e.peso ? e.peso.toString() : '');
      let repsStr =
        detJson.repsD || sDetail?.repsD || (e.repeticiones ? e.repeticiones.toString() : '');
      const pesoIStr = detJson.pesoI || sDetail?.pesoI || '';
      const repsIStr = detJson.repsI || sDetail?.repsI || '';
      const rirStr = detJson.rir || sDetail?.rir || '';
      const notaStr = detJson.nota || sDetail?.nota || '';
      if (!sDetail?.pesoD && !detJson.pesoD && sDetail?.resumen) {
        const matchK = sDetail.resumen.match(/(\d+(\.\d+)?)k/);
        if (matchK) pesoStr = matchK[1];
        const matchR = sDetail.resumen.match(/(\d+)r/);
        if (matchR) repsStr = matchR[1];
      }
      const rParciales = detJson.repsParciales || sDetail?.repsParciales || 0;
      const tieneP = Boolean(sDetail?.tieneParciales || rParciales > 0);
      const dropsFuente =
        Array.isArray(detJson.drops) && detJson.drops.length > 0
          ? detJson.drops
          : sDetail?.drops || [];
      const esDrop = Boolean(detJson.esDropset || sDetail?.esDropset || dropsFuente.length > 0);
      const dropsArray: DropItemEjecucion[] = dropsFuente.map((d: any, dIdx: number) => ({
        orden: d.orden || dIdx + 1,
        kg: d.kg != null ? String(d.kg) : '',
        reps: d.reps != null ? String(d.reps) : '',
        rir: d.rir != null ? String(d.rir) : undefined,
      }));
      const estado =
        detJson.estado || sDetail?.estado || (detJson.tipo === 'fallo' ? 'fallo' : 'normal');
      const cargaD =
        detJson.carga ||
        (sDetail?.placasD
          ? { tipo: 'placas' as const, placas: Number(sDetail.placasD) || 0 }
          : undefined) ||
        (!tieneSeriesEnJson &&
        !parsed.detallesSets.length &&
        prefEj?.tipo &&
        prefEj.tipo !== 'kg'
          ? crearCargaInicial(prefEj)
          : undefined);
      const cargaI =
        detJson.cargaI ||
        (sDetail?.placasI
          ? { tipo: 'placas' as const, placas: Number(sDetail.placasI) || 0 }
          : undefined) ||
        (esUniEj && cargaD ? { ...cargaD } : undefined);

      return {
        id: `${e.id}_s${i}`,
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
      modoKg:
        inferirTipoCargaDesdeSeries(seriesArray) !== 'kg'
          ? inferirTipoCargaDesdeSeries(seriesArray)
          : prefEj?.tipo,
      modoReps:
        prefEj?.modoReps ||
        (seriesArray.some((s) => s.repsMin || s.repsMax) ? 'rango' : 'reps'),
      modoTiempo:
        (cargasGuardadas[0] as any)?.modoTiempo ||
        (seriesArray[0]?.tiempoCardio?.includes(':') ? 'mmss' : 'min'),
      modoMetricaCardio:
        (cargasGuardadas[0] as any)?.modoMetricaCardio ||
        inferirModoCardio(seriesArray[0]),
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
      superserieGrupoId: (cargasGuardadas[0] as any)?.superserieGrupoId || null,
    };
  });

  return { ejercicios, notasTexto };
}

function calcularInsigniaSerie(
  ej: EjercicioState,
  serie: SerieEjecucion,
  hist?: HistoricoEjercicio
): { tipo: 'pr' | 'sobrecarga'; texto: string } | null {
  if (ej.esCardio || !hist || hist.series.length === 0 || !serie.completado || serie.estado === 'no_hecha') {
    return null;
  }

  const pesoActual = Number(serie.peso) || 0;
  const repsActual = Number(serie.reps) || 0;
  const placasActual = serie.carga?.tipo === 'placas' ? Math.max(0, Math.floor(serie.carga.placas || 0)) : 0;

  // Evaluar 1RM estimado frente al mejor histórico del ejercicio
  if (pesoActual > 0 && repsActual > 0) {
    const e1rmActual = calcular1RMEstimado(pesoActual, repsActual) ?? 0;
    let mejorE1rmHist = 0;
    let mejorPesoHist = 0;
    for (const sh of hist.series) {
      const p = Math.max(Number(sh.peso) || 0, Number(sh.pesoI) || 0);
      const r = Math.max(Number(sh.reps) || 0, Number(sh.repsI) || 0);
      if (p > mejorPesoHist) mejorPesoHist = p;
      const e = calcular1RMEstimado(p, r) ?? 0;
      if (e > mejorE1rmHist) mejorE1rmHist = e;
    }

    if (mejorE1rmHist > 0 && e1rmActual > mejorE1rmHist + 0.4) {
      return { tipo: 'pr', texto: `Nuevo 1RM est. ${Math.round(e1rmActual)} kg` };
    }
    if (mejorPesoHist > 0 && pesoActual > mejorPesoHist) {
      const delta = Math.round((pesoActual - mejorPesoHist) * 100) / 100;
      return { tipo: 'sobrecarga', texto: `+${delta} kg vs previa` };
    }
    return null;
  }

  if (placasActual > 0 && repsActual > 0) {
    let mejorPlacasHist = 0;
    for (const sh of hist.series) {
      const pl = Math.max(
        sh.carga?.tipo === 'placas' ? sh.carga.placas || 0 : 0,
        sh.cargaI?.tipo === 'placas' ? sh.cargaI.placas || 0 : 0
      );
      if (pl > mejorPlacasHist) mejorPlacasHist = pl;
    }
    if (mejorPlacasHist > 0 && placasActual > mejorPlacasHist) {
      return { tipo: 'sobrecarga', texto: `+${placasActual - mejorPlacasHist} pl vs previa` };
    }
  }

  return null;
}

function calcularEtiquetasSuperserie(ejercicios: EjercicioState[]): (string | null)[] {
  const grupoALetra = new Map<string, string>();
  const contadorGrupo = new Map<string, number>();
  let siguienteLetra = 65; // 'A'

  return ejercicios.map((ej) => {
    const gid = ej.superserieGrupoId;
    if (!gid) return null;
    if (!grupoALetra.has(gid)) {
      grupoALetra.set(gid, String.fromCharCode(siguienteLetra));
      siguienteLetra += 1;
    }
    const letra = grupoALetra.get(gid)!;
    const num = (contadorGrupo.get(gid) ?? 0) + 1;
    contadorGrupo.set(gid, num);
    return `${letra}${num}`;
  });
}

function PantallaCargaResumen({
  onClose,
  topInset,
  gutter,
}: {
  onClose: () => void;
  topInset: number;
  gutter: number;
}) {
  const progreso = useSharedValue(0.15);
  useEffect(() => {
    progreso.value = withTiming(0.92, {
      duration: 900,
      easing: Easing.out(Easing.cubic),
    });
  }, [progreso]);
  const barraEstilo = useAnimatedStyle(() => ({
    width: `${Math.min(100, Math.max(12, progreso.value * 100))}%`,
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
        accessibilityLabel="Cancelar carga del resumen"
      >
        <Ionicons name="close" size={20} color={noir.platinum} />
      </Pressable>
      <View style={styles.cargaCard}>
        <View style={styles.cargaIconBox}>
          <Ionicons name="document-text-outline" size={28} color={noir.lavender} />
        </View>
        <Text style={styles.cargaKicker}>RUTINIA · CARGANDO RESUMEN</Text>
        <Text style={styles.cargaTitulo}>Cargando resumen</Text>
        <Text style={styles.cargaSubtitulo}>
          Organizando tus ejercicios, series y estadísticas...
        </Text>
        <View style={styles.cargaBarraTrack}>
          <Animated.View style={[styles.cargaBarraFill, barraEstilo]}>
            <LinearGradient
              colors={[noir.info, '#2DD4BF', noir.mint]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheetFill}
            />
          </Animated.View>
        </View>
        <View style={styles.cargaEstadoRow}>
          <ActivityIndicator size="small" color={noir.mint} />
          <Text style={styles.cargaEstadoText}>Un momento...</Text>
        </View>
      </View>
    </View>
  );
}

const StyleSheetFill = { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 };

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
  const [altoTecladoEntrenamiento, setAltoTecladoEntrenamiento] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const nodoFocoRef = useRef<View | null>(null);
  const registrarNodoFoco = useCallback((nodo: View | null) => {
    if (nodo) nodoFocoRef.current = nodo;
  }, []);
  const scrollBottomPad =
    (focusTeclado
      ? Math.max(altoTecladoEntrenamiento + 16, 320)
      : isKeyboardVisible
      ? 16
      : dockHeight) +
    barBottomPadding +
    20;

  const [ejerciciosState, setEjerciciosState] = useState<EjercicioState[]>([]);
  const ejerciciosStateActualRef = useRef(ejerciciosState);
  const [preferenciasCarga, setPreferenciasCarga] = useState<
    Record<string, ReturnType<typeof normalizarPreferenciaCarga>>
  >({});
  const [preferenciasUI, setPreferenciasUI] = useState<PreferenciasEntrenamientoUI>(
    PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO
  );
  const [ejercicioActivoIndex, setEjercicioActivoIndex] = useState(0);
  const [direccionCambio, setDireccionCambio] = useState<1 | -1>(1);
  const ejercicioActivoIndexRef = useRef(0);
  const [notasSesion, setNotasSesion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [historialMap, setHistorialMap] = useState<HistoricoMap>({});
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [enLobby, setEnLobby] = useState(!modoReanudar && !esModoResumen);
  const [estadoTimer, setEstadoTimer] = useState<EstadoTimer | null>(null);
  const [segundosResumen, setSegundosResumen] = useState(0);
  const [estadoDescanso, setEstadoDescanso] = useState<EstadoDescanso | null>(null);
  const [resumenVisible, setResumenVisible] = useState(false);
  const [carruselArrastrando, setCarruselArrastrando] = useState(false);
  const [reordenarVisible, setReordenarVisible] = useState(false);
  const [claveSincronizada, setClaveSincronizada] = useState('');

  // Máquina de estados única para bottom sheets y diálogos (sin setTimeout encadenados)
  const [sheetActivo, setSheetActivo] = useState<SheetActivo>(null);
  const [selectorIntercambio, setSelectorIntercambio] = useState<{
    ejIdx: number;
    modo: 'solo_hoy' | 'rutina';
    accion?: 'agregar';
    posicion?: number;
  } | null>(null);
  const selectorAtrasRef = useRef<(() => void) | null>(null);
  const selectorCierreRecienteRef = useRef(false);
  const selectorCierreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const SELECTOR_CLOSE_GUARD_MS = 500;
  const selectorRecienCerrado = () => selectorCierreRecienteRef.current;
  const cerrarSelectorIntercambio = useCallback(() => {
    selectorCierreRecienteRef.current = true;
    if (selectorCierreTimerRef.current) clearTimeout(selectorCierreTimerRef.current);
    selectorCierreTimerRef.current = setTimeout(() => {
      selectorCierreRecienteRef.current = false;
      selectorCierreTimerRef.current = null;
    }, SELECTOR_CLOSE_GUARD_MS);
    setSelectorIntercambio(null);
  }, []);

  const [previaEjercicio, setPreviaEjercicio] = useState<{ ejIdx: number; nombre: string } | null>(
    null
  );
  const [configuracionCargaModal, setConfiguracionCargaModal] = useState<{
    ejIdx: number;
    tipo?: TipoCarga;
  } | null>(null);
  const [snackbar, setSnackbar] = useState<{
    mensaje: string;
    onDeshacer?: () => void;
    textoAccion?: string;
  } | null>(null);
  const snackbarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncDiaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoAvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sincronización optimista en 0 ms durante render al abrir o cambiar de sesión (patrón React 19).
  const claveSesion =
    visible && registro
      ? `${registro.id}|${modoReanudar ? 'reanudar' : 'normal'}|${
          esModoResumen ? 'resumen' : 'entrenar'
        }`
      : '';

  if (claveSesion !== claveSincronizada) {
    setClaveSincronizada(claveSesion);
    if (!claveSesion || !registro) {
      setResumenVisible(false);
      setEnLobby(true);
      setEjerciciosState([]);
      setNotasSesion('');
      setHistorialMap({});
      setCargandoHistorial(false);
      setEstadoTimer(null);
      setSegundosResumen(0);
      setEstadoDescanso(null);
      setEjercicioActivoIndex(0);
      setFocusTeclado(null);
      setSheetActivo(null);
      setReordenarVisible(false);
      setSelectorIntercambio(null);
      setPreviaEjercicio(null);
      setConfiguracionCargaModal(null);
      setSnackbar(null);
    } else {
      const inicial = construirEjerciciosDesdeRegistro(registro, {});
      const idxInicial = limitarIndiceEjercicio(
        inferirEjercicioActivo(inicial.ejercicios),
        inicial.ejercicios.length
      );
      setEjerciciosState(inicial.ejercicios);
      setNotasSesion(inicial.notasTexto);
      setEjercicioActivoIndex(idxInicial);
      setEnLobby(!esModoResumen && !modoReanudar);
      setResumenVisible(esModoResumen);
      setHistorialMap({});
      setCargandoHistorial(true);
      setEstadoDescanso(null);
      setFocusTeclado(null);
      setSheetActivo(null);
      setReordenarVisible(false);
      setSelectorIntercambio(null);
      setPreviaEjercicio(null);
      setConfiguracionCargaModal(null);
      setSnackbar(null);
    }
  }

  const mostrarSnackbar = useCallback(
    (mensaje: string, onDeshacer?: () => void, textoAccion?: string) => {
      if (snackbarTimerRef.current) clearTimeout(snackbarTimerRef.current);
      setSnackbar({ mensaje, onDeshacer, textoAccion });
      snackbarTimerRef.current = setTimeout(() => {
        setSnackbar(null);
      }, 6000);
    },
    []
  );

  // Mantener pantalla encendida solo mientras entrena activamente y sin pausa.
  useKeepAwakeSesion(visible && !enLobby && !esModoResumen && !estadoTimer?.pausado);

  useEffect(() => {
    ejerciciosStateActualRef.current = ejerciciosState;
  }, [ejerciciosState]);

  useEffect(
    () => () => {
      if (snackbarTimerRef.current) clearTimeout(snackbarTimerRef.current);
      if (syncDiaTimerRef.current) clearTimeout(syncDiaTimerRef.current);
      if (autoAvanceTimerRef.current) clearTimeout(autoAvanceTimerRef.current);
      if (selectorCierreTimerRef.current) clearTimeout(selectorCierreTimerRef.current);
    },
    []
  );

  // Flush de borrador debounced al cerrar el modal y sincronización del ref activo
  useEffect(() => {
    ejercicioActivoIndexRef.current = ejercicioActivoIndex;
  }, [ejercicioActivoIndex]);

  useEffect(() => {
    if (!visible) {
      void flushBorradorSesion();
    }
  }, [visible]);

  // Hidratación asíncrona de borrador, preferencias e historial en segundo plano
  useEffect(() => {
    if (!visible || !registro) return;
    let cancelado = false;

    const hidratar = async () => {
      const [borradorPrevio, prefsLocales, prefsUI] = await Promise.all([
        obtenerBorradorSesion(registro.id),
        leerPreferenciasCarga().catch(
          () => ({} as Record<string, ReturnType<typeof normalizarPreferenciaCarga>>)
        ),
        leerPreferenciasEntrenamientoUI().catch(() => PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO),
      ]);
      if (cancelado) return;
      setPreferenciasCarga(prefsLocales);
      setPreferenciasUI(prefsUI);

      let parsedEjercicios: EjercicioState[] = [];
      let notasTexto = '';

      if (
        !esModoResumen &&
        borradorPrevio &&
        borradorPrevio.ejerciciosState &&
        borradorPrevio.ejerciciosState.length > 0
      ) {
        parsedEjercicios = borradorPrevio.ejerciciosState.map((ej) => {
          const esCardioEj = detectarCardio(ej.nombre, ej.esCardio);
          const prefEj = prefsLocales[normalizarNombreParaPreferencia(ej.nombre)];
          const esUniRestaurado =
            !esCardioEj &&
            (typeof ej.esUnilateral === 'boolean'
              ? ej.esUnilateral
              : typeof prefEj?.esUnilateral === 'boolean'
              ? prefEj.esUnilateral
              : parsearEjercicioInfo({ nombre: ej.nombre }).esUnilateral);
          return {
            ...ej,
            esCardio: esCardioEj,
            esUnilateral: esUniRestaurado,
            modoReps: ej.modoReps || prefEj?.modoReps,
            series: ej.series.map((s) => {
              const estado = s.estado || (s.tipo === 'fallo' ? 'fallo' : 'normal');
              return {
                ...s,
                repsParciales: s.repsParciales || 0,
                tieneParciales: Boolean(
                  s.tieneParciales || (s.repsParciales && s.repsParciales > 0)
                ),
                esDropset: Boolean(s.esDropset || (s.drops && s.drops.length > 0)),
                esRestPause: Boolean(s.esRestPause),
                drops: s.drops ? s.drops.map((d) => ({ ...d })) : [],
                estado,
                tipo: s.tipo || (estado === 'fallo' ? 'fallo' : 'normal'),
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
        const reconstruido = construirEjerciciosDesdeRegistro(registro, prefsLocales);
        parsedEjercicios = reconstruido.ejercicios;
        notasTexto = reconstruido.notasTexto;
      }

      const indiceRestaurado = limitarIndiceEjercicio(
        borradorPrevio?.ejercicioActivoIndex ?? inferirEjercicioActivo(parsedEjercicios),
        parsedEjercicios.length
      );
      setNotasSesion(notasTexto);
      setEjerciciosState(parsedEjercicios);
      ejerciciosStateActualRef.current = parsedEjercicios;
      ejercicioActivoIndexRef.current = indiceRestaurado;
      setEjercicioActivoIndex(indiceRestaurado);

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
          setSegundosResumen(duracionSegs);
          setEnLobby(false);
          setResumenVisible(true);
        }
      } else if (borradorPrevio || modoReanudar) {
        const timerState = await obtenerOIniciarTimer(registro.id);
        if (!cancelado) {
          setEstadoTimer(timerState);
          setEnLobby(false);
        }
        const nombreRutina =
          registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento';
        void guardarBorradorSesion(
          registro.id,
          {
            nombreRutina,
            fechaISO: registro.fecha,
            notasSesion: notasTexto,
            ejerciciosState: parsedEjercicios,
            ejercicioActivoIndex: indiceRestaurado,
          },
          { inmediato: true, estadoTimer: timerState }
        );
      }

      // 2. Cargar historial previo en segundo plano sin bloquear la UI
      const map: HistoricoMap = {};
      try {
        if (registro.rutina_id) {
          const sesionPrevia = await obtenerHistorialPrevioRutina(
            registro.rutina_id,
            registro.fecha
          );
          if (!cancelado && sesionPrevia) {
            const dObj = new Date(sesionPrevia.fecha + 'T12:00:00');
            const fechaPrevStr = `${nombreDia(dObj)} ${dObj.getDate()}`;
            for (const ePrev of sesionPrevia.ejercicios_registro || []) {
              if (ePrev.nombre.startsWith('📌')) continue;
              const parsedPrev = parsearEjercicioInfo(ePrev);
              const clave = claveHistorialEjercicio(parsedPrev.nombreLimpio);
              let cargasPrevias: {
                carga?: CargaSerie | null;
                cargaI?: CargaSerie | null;
                estado?: string;
              }[] = [];
              try {
                cargasPrevias = JSON.parse((ePrev as any).detalles_json || '[]');
              } catch {
                cargasPrevias = [];
              }
              const sPrevArray: SerieHistorica[] = parsedPrev.detallesSets
                .filter(
                  (ds, idx) => (cargasPrevias[idx]?.estado || ds.estado) !== 'no_hecha'
                )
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
                    reps:
                      ds.repsD ||
                      (ePrev.repeticiones ? ePrev.repeticiones.toString() : ''),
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
                      (ds.placasD
                        ? { tipo: 'placas', placas: Number(ds.placasD) || 0 }
                        : undefined),
                    cargaI:
                      detalleCarga?.cargaI ||
                      (ds.placasI
                        ? { tipo: 'placas', placas: Number(ds.placasI) || 0 }
                        : undefined),
                  };
                });
              const seriesFinales =
                sPrevArray.length > 0
                  ? sPrevArray
                  : [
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
                map[clave] = { fechaFormateada: fechaPrevStr, series: seriesFinales };
              }
            }
          }
        }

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
              const hist = await cargarHistoricoEjercicioIndividual(
                nombre,
                registro.fecha,
                registro.id
              );
              return [clave, hist] as const;
            })
          );
          for (const [clave, hist] of entradas) {
            if (hist && tieneDatosSerieHistorica(hist.series)) {
              map[clave] = hist;
            }
          }
        }
        if (!cancelado) setHistorialMap(map);
      } finally {
        if (!cancelado) setCargandoHistorial(false);
      }
    };

    void hidratar();

    return () => {
      cancelado = true;
    };
  }, [visible, registro, modoReanudar, esModoResumen]);

  const etiquetasSuperserie = useMemo(
    () => calcularEtiquetasSuperserie(ejerciciosState),
    [ejerciciosState]
  );

  const itemsCarrusel = useMemo(
    () =>
      ejerciciosState.map((ej, idx) => ({
        id: ej.id || `ej-${idx}`,
        nombre: ej.nombre,
        completado:
          ej.series.length > 0 &&
          ej.series.every((s) => s.completado || s.estado === 'no_hecha'),
        totalSeries: ej.series.filter((s) => s.estado !== 'no_hecha').length,
        seriesCompletadas: ej.series.filter(
          (s) => s.completado && s.estado !== 'no_hecha'
        ).length,
        origenSesion: ej.origenSesion || 'rutina',
        superserieEtiqueta: etiquetasSuperserie[idx],
      })),
    [ejerciciosState, etiquetasSuperserie]
  );

  const indexValido = Math.min(
    Math.max(0, ejercicioActivoIndex),
    Math.max(0, ejerciciosState.length - 1)
  );
  const ejActivo = ejerciciosState[indexValido] || ejerciciosState[0];
  const modoKgActivo = ejActivo ? resolverModoCargaEjercicio(ejActivo) : 'kg';
  const modoRepsActivo = ejActivo ? resolverModoRepsEjercicio(ejActivo) : 'reps';

  // Prefetch inteligente de GIFs para los próximos 2 ejercicios
  useEffect(() => {
    if (!visible || ejerciciosState.length === 0) return;
    const candidatos = [ejerciciosState[indexValido + 1], ejerciciosState[indexValido + 2]].filter(
      Boolean
    ) as EjercicioState[];
    const urls = candidatos
      .map((ej) => {
        const nombre = parsearEjercicioInfo({ nombre: ej.nombre }).nombreLimpio || ej.nombre;
        return obtenerGifEjercicio(nombre).gifUrl;
      })
      .filter((u): u is string => Boolean(u));

    if (urls.length === 0) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      urls.forEach((url) => {
        try {
          const img = new window.Image();
          img.src = url;
        } catch {}
      });
    } else {
      ExpoImage.prefetch(urls, 'disk').catch(() => undefined);
    }
  }, [visible, indexValido, ejerciciosState]);

  const seriesFocus = useMemo(() => {
    if (!ejActivo) return [];
    const hist =
      historialMap[claveHistorialEjercicio(ejActivo.nombre)] ??
      historialMap[ejActivo.nombre];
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
        insignia: calcularInsigniaSerie(ejActivo, s, hist),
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

  const esCardioActivo = Boolean(
    ejActivo && detectarCardio(ejActivo.nombre, ejActivo.esCardio)
  );
  const modoTiempoActivo = ejActivo?.modoTiempo || 'min';
  const modoMetricaActivo = ejActivo?.modoMetricaCardio || 'velocidad';
  const seriesCompletadasActivo = ejActivo
    ? ejActivo.series.filter((s) => s.completado && s.estado !== 'no_hecha').length
    : 0;
  const totalSeriesActivo =
    ejActivo?.series.filter((s) => s.estado !== 'no_hecha').length || 0;
  const indiceSerieDockRaw =
    ejActivo?.series.findIndex((s) => !s.completado && s.estado !== 'no_hecha') ?? -1;
  const indiceSerieDock = indiceSerieDockRaw >= 0 ? indiceSerieDockRaw : null;
  const siguienteEjercicioIdx =
    indexValido + 1 < ejerciciosState.length ? indexValido + 1 : null;
  const todasCompletadasActivo =
    Boolean(ejActivo?.series.length) &&
    ejActivo.series.every((s) => s.completado || s.estado === 'no_hecha');

  // Cálculo memorizado de métricas de resumen: solo se evalúa cuando el resumen es visible.
  const metricasResumen = useMemo(() => {
    if (!resumenVisible) {
      return { volumenTotalKg: 0, ejerciciosResumen: [] as EjercicioResumen[] };
    }
    let volumenTotalKg = 0;
    const ejerciciosResumen: EjercicioResumen[] = ejerciciosState.map((ej, ejIdx) => {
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
          const pI = ej.esUnilateral
            ? Number(s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso) || 0
            : 0;
          const rI = ej.esUnilateral
            ? Number(s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps) || 0
            : 0;
          volumenTotalKg += pD * rD + pI * rI;
          if (s.esDropset && s.drops && s.drops.length > 0) {
            s.drops.forEach((d) => {
              volumenTotalKg += (Number(d.kg) || 0) * (Number(d.reps) || 0);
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
      const histEj =
        historialMap[claveHistorialEjercicio(ej.nombre)] ?? historialMap[ej.nombre];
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
        .reduce(
          (acum, s) => {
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
          },
          { minutos: 0, distancia: 0, minutosIntensidad: 0, intensidad: 0 }
        );
      return {
        id: ej.id,
        nombre: ej.nombre,
        esCardio,
        tiempoTotalMin: esCardio ? cardio.minutos : undefined,
        velocidadMedia:
          esCardio && cardio.minutos > 0 ? cardio.distancia / (cardio.minutos / 60) : undefined,
        intensidadResumen:
          esCardio && cardio.minutosIntensidad > 0
            ? `RPE ${formatearNumeroCardio(cardio.intensidad / cardio.minutosIntensidad)}/10`
            : undefined,
        esUnilateral: ej.esUnilateral,
        seriesTotal: ej.series.filter((s) => s.estado !== 'no_hecha').length,
        seriesCompletadas,
        seriesNoHechas: ej.series.filter((s) => s.estado === 'no_hecha').length,
        pesoMaximo: maxPeso,
        repsMaximas: maxReps,
        tieneSobrecarga,
        notaEjercicio: ej.notaEjercicio?.trim() || '',
        origenSesion: ej.origenSesion || 'rutina',
        ordenSesion: ej.ordenSesion ?? ejIdx + 1,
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
          repsParciales: s.repsParciales || 0,
          esDropset: Boolean(s.esDropset),
          esRestPause: Boolean(s.esRestPause),
          drops: (s.drops || []).map((drop) => ({
            orden: drop.orden,
            kg: drop.kg,
            reps: drop.reps,
            rir: drop.rir,
          })),
        })),
      };
    });
    return { volumenTotalKg, ejerciciosResumen };
  }, [resumenVisible, ejerciciosState, historialMap]);

  // Mantiene el campo activo de la tabla visible por encima del teclado de entrenamiento.
  useEffect(() => {
    if (!focusTeclado || altoTecladoEntrenamiento <= 0) return;
    const temporizador = setTimeout(() => {
      const nodo = nodoFocoRef.current;
      const scroll = scrollRef.current;
      const viewport = scroll?.getNativeScrollRef();
      if (!nodo || !scroll || !viewport) return;
      nodo.measureInWindow((_x, y, _ancho, alto) => {
        viewport.measureInWindow((_sx, sy, _sw, sh) => {
          const margen = 12;
          const limiteSuperior = sy + margen;
          const limiteInferior = sy + sh - altoTecladoEntrenamiento - margen;
          const espacioVisible = limiteInferior - limiteSuperior;
          if (espacioVisible <= 0) return;
          let delta = 0;
          if (espacioVisible < alto) {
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

  const totalSeriesEnSesion = ejerciciosState.reduce(
    (acc, ej) => acc + ej.series.filter((s) => s.estado !== 'no_hecha').length,
    0
  );
  const totalSeriesCompletadas = ejerciciosState.reduce(
    (acc, ej) => acc + ej.series.filter((s) => s.completado && s.estado !== 'no_hecha').length,
    0
  );
  const totalSeriesNoHechas = ejerciciosState.reduce(
    (acc, ej) => acc + ej.series.filter((s) => s.estado === 'no_hecha').length,
    0
  );

  const cancelarAutoAvance = () => {
    if (autoAvanceTimerRef.current) {
      clearTimeout(autoAvanceTimerRef.current);
      autoAvanceTimerRef.current = null;
    }
  };

  const iniciarEntrenamiento = () => {
    if (!registro) return;
    setFocusTeclado(null);
    setEnLobby(false);
    void seguro(async () => {
      const st = await obtenerOIniciarTimer(registro.id);
      setEstadoTimer(st);
      await guardarBorradorSesion(
        registro.id,
        {
          nombreRutina: registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento',
          fechaISO: registro.fecha,
          notasSesion,
          ejerciciosState: ejerciciosStateActualRef.current,
          ejercicioActivoIndex: ejercicioActivoIndexRef.current,
        },
        { inmediato: true, estadoTimer: st }
      );
    });
  };

  const togglePausaTimer = async () => {
    if (!estadoTimer) return;
    await flushBorradorSesion();
    const nuevoSt = await alternarPausaTimer(estadoTimer);
    setEstadoTimer(nuevoSt);
    await emitirCambioSesionActiva();
  };

  const actualizarPreferenciasUI = (patch: Partial<PreferenciasEntrenamientoUI>) => {
    setPreferenciasUI((prev) => ({ ...prev, ...patch }));
    guardarPreferenciasEntrenamientoUI(patch).catch(() => undefined);
  };

  const toggleCompactoHero = () => {
    actualizarPreferenciasUI({ modoCompactoHero: !preferenciasUI.modoCompactoHero });
  };

  const construirPayloadEjercicio = (ej: EjercicioState, ordenIdx?: number) => {
    const esCardio = detectarCardio(ej.nombre, ej.esCardio);
    const primeraSerie = ej.series[0];
    const numSeriesTotal = ej.series.length;
    const repsPrimeraRaw = primeraSerie?.reps || (ej.esUnilateral ? primeraSerie?.repsI : '');
    const pesoPrimeroRaw = primeraSerie?.peso || (ej.esUnilateral ? primeraSerie?.pesoI : '');
    const repsPrimera = esCardio
      ? null
      : primeraSerie?.repsMin ?? (repsPrimeraRaw ? Number(repsPrimeraRaw) : null);
    const pesoPrimero = !esCardio && pesoPrimeroRaw ? Number(pesoPrimeroRaw) : null;
    const seriesTrabajadas = ej.series.filter((s) => s.estado !== 'no_hecha');
    const todasCompletadas =
      seriesTrabajadas.length > 0 && seriesTrabajadas.every((s) => s.completado);
    const tieneDatos = ej.series.some((s) =>
      Boolean(
        s.peso ||
          s.reps ||
          s.tiempoCardio ||
          s.velocidad ||
          s.distancia ||
          s.ritmo ||
          s.nivelCardio ||
          s.intensidad ||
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
              const tiempo = s.tiempoCardio
                ? s.tiempoCardio.includes(':')
                  ? s.tiempoCardio
                  : `${s.tiempoCardio}m`
                : '';
              const partes = [
                s.estado === 'no_hecha'
                  ? '[NH]'
                  : s.tipo === 'calentamiento'
                  ? '[W]'
                  : s.tipo === 'intervalo'
                  ? '[INT]'
                  : '',
                tiempo,
                s.velocidad ? `${s.velocidad}km/h` : '',
                s.distancia ? `${s.distancia}km` : '',
                s.ritmo ? `${s.ritmo}/km` : '',
                s.nivelCardio ? `Nv${s.nivelCardio}` : '',
                s.intensidad
                  ? s.intensidad.startsWith('Z')
                    ? s.intensidad
                    : `RPE${s.intensidad}`
                  : '',
                s.nota ? `[${s.nota}]` : '',
                s.completado && s.estado !== 'no_hecha' ? '✓' : '',
              ];
              return `${idx + 1}ª: ${partes.filter(Boolean).join(' ')}`;
            }
            let dropsStr = '';
            if (s.esDropset && s.drops && s.drops.length > 0) {
              dropsStr =
                s.drops
                  .map(
                    (d) =>
                      ` → ${d.kg}k ${d.reps}r${d.rir ? ` RIR ${d.rir}` : ''}`
                  )
                  .join('') + ' ↓';
            }
            const tecnicaTag = s.esRestPause ? '[RP]' : '';
            if (ej.esUnilateral) {
              const placasDVal =
                s.carga?.tipo === 'placas' ? Math.floor(s.carga.placas || 0) : 0;
              const pD = [
                s.peso ? `${s.peso}k` : '',
                placasDVal > 0 ? `${placasDVal}pl` : '',
              ]
                .filter(Boolean)
                .join(' ');
              const rD = s.reps
                ? s.repsParciales && s.repsParciales > 0
                  ? `${s.reps}r+${s.repsParciales}p`
                  : `${s.reps}r`
                : '';
              const strD = [pD, rD].filter(Boolean).join(' ');
              const pesoIVal =
                s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso;
              const placasIExplicita =
                s.cargaI?.tipo === 'placas' ? Math.floor(s.cargaI.placas || 0) : 0;
              const placasIVal =
                placasIExplicita > 0
                  ? placasIExplicita
                  : !s.pesoI && (!s.cargaI || s.cargaI.tipo === 'placas')
                  ? placasDVal
                  : 0;
              const repsIVal =
                s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps;
              const pI = [
                pesoIVal ? `${pesoIVal}k` : '',
                placasIVal > 0 ? `${placasIVal}pl` : '',
              ]
                .filter(Boolean)
                .join(' ');
              const rI = repsIVal
                ? s.repsParciales && s.repsParciales > 0
                  ? `${repsIVal}r+${s.repsParciales}p`
                  : `${repsIVal}r`
                : '';
              const strI = [pI, rI].filter(Boolean).join(' ');
              const rir = s.rir ? `RIR ${s.rir}` : '';
              const n = s.nota ? `[${s.nota}]` : '';
              const estadoTag =
                s.estado === 'no_hecha'
                  ? '[NH]'
                  : s.estado === 'fallo'
                  ? '[F]'
                  : s.tipo === 'calentamiento'
                  ? '[W]'
                  : '';
              const objetivoTag = s.repsMin
                ? `[OBJ:${s.repsMin}${
                    s.repsMax && s.repsMax !== s.repsMin ? `-${s.repsMax}` : ''
                  }]`
                : '';
              const c = s.completado && s.estado !== 'no_hecha' ? '✓' : '';
              const resumenBrazo = `D ${strD} | I ${strI}`.trim();
              return `${idx + 1}ª: ${[
                estadoTag,
                tecnicaTag,
                resumenBrazo,
                objetivoTag,
                rir,
                dropsStr,
                n,
                c,
              ]
                .filter(Boolean)
                .join(' ')}`;
            }
            const placasVal =
              s.carga?.tipo === 'placas' ? Math.floor(s.carga.placas || 0) : 0;
            const p = [
              s.peso ? `${s.peso}k` : '',
              placasVal > 0 ? `${placasVal}pl` : '',
            ]
              .filter(Boolean)
              .join(' ');
            const r = s.reps
              ? s.repsParciales && s.repsParciales > 0
                ? `${s.reps}r+${s.repsParciales}p`
                : `${s.reps}r`
              : '';
            const rir = s.rir ? `RIR ${s.rir}` : '';
            const n = s.nota ? `[${s.nota}]` : '';
            const estadoTag =
              s.estado === 'no_hecha'
                ? '[NH]'
                : s.estado === 'fallo'
                ? '[F]'
                : s.tipo === 'calentamiento'
                ? '[W]'
                : '';
            const objetivoTag = s.repsMin
              ? `[OBJ:${s.repsMin}${
                  s.repsMax && s.repsMax !== s.repsMin ? `-${s.repsMax}` : ''
                }]`
              : '';
            const c = s.completado && s.estado !== 'no_hecha' ? '✓' : '';
            return `${idx + 1}ª: ${[estadoTag, tecnicaTag, p, r, objetivoTag, rir, dropsStr, n, c]
              .filter(Boolean)
              .join(' ')}`;
          })
          .join(' • ')
      : '';
    const tagU = ej.esUnilateral ? '[U] ' : '';
    const nombreLimpio = ej.nombre.trim().replace(/^\[U(NILATERAL)?\]\s*/i, '');
    const nombreBase = tagU + nombreLimpio;
    const nombreConDetalle = resumenSeries
      ? `${nombreBase} (${resumenSeries})`
      : nombreBase;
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
      ordenSesion: (ordenIdx ?? ejerciciosState.indexOf(ej)) + 1,
    };
  };

  const programarPersistenciaEstructuraDia = (lista: EjercicioState[]) => {
    if (!registro || esModoResumen || registro.id.startsWith('local_')) return;
    if (syncDiaTimerRef.current) clearTimeout(syncDiaTimerRef.current);
    const snapshot = lista.map((ej, idx) => ({ ...ej, ordenSesion: idx + 1 }));
    syncDiaTimerRef.current = setTimeout(() => {
      void (async () => {
        try {
          const existentes = snapshot
            .map((ej, idx) => ({ ej, idx }))
            .filter(({ ej }) => !esIdTemporal(ej.id))
            .map(({ ej, idx }) => {
              const payload = construirPayloadEjercicio(ej, idx);
              return {
                id: ej.id,
                orden: idx,
                datos: {
                  nombre: payload.nombreConDetalle,
                  series: payload.numSeriesTotal,
                  repeticiones: payload.repsPrimera,
                  peso: payload.pesoPrimero,
                  orden: idx,
                  ejercicio_nombre: ej.nombre,
                  detalles_json: serializarSeries(ej, idx + 1),
                },
              };
            });
          if (existentes.length > 0) {
            const { idsConOrden } = await persistirLoteEjerciciosSesion(existentes, []);
            await actualizarOrdenEjerciciosRegistro(idsConOrden);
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
    indiceActivo: number = ejercicioActivoIndexRef.current,
    inmediato = false
  ) => {
    if (!registro || esModoResumen) return;
    const nombreRutina =
      registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento';
    void guardarBorradorSesion(
      registro.id,
      {
        nombreRutina,
        fechaISO: registro.fecha,
        notasSesion: nTexto,
        ejerciciosState: nextState,
        ejercicioActivoIndex: limitarIndiceEjercicio(indiceActivo, nextState.length),
      },
      { inmediato, estadoTimer }
    );
  };

  const fijarIndiceActivo = (index: number, total: number = ejerciciosState.length) => {
    const prev = ejercicioActivoIndexRef.current;
    const siguiente = limitarIndiceEjercicio(index, total);
    if (siguiente !== prev) {
      setDireccionCambio(siguiente > prev ? 1 : -1);
    }
    ejercicioActivoIndexRef.current = siguiente;
    setEjercicioActivoIndex(siguiente);
    return siguiente;
  };

  const seleccionarEjercicioActivo = (index: number) => {
    cancelarAutoAvance();
    const siguiente = fijarIndiceActivo(index);
    setFocusTeclado(null);
    guardarDraftAuto(ejerciciosState, notasSesion, siguiente);
    if (scrollOffsetRef.current > 24) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  };

  const manejarSwipeEjercicio = (direccion: -1 | 1) => {
    const destino = indexValido + direccion;
    if (destino < 0 || destino >= ejerciciosState.length) return;
    seleccionarEjercicioActivo(destino);
  };

  const obtenerPreferenciaEjercicio = (ej: EjercicioState) =>
    preferenciasCarga[normalizarNombreParaPreferencia(ej.nombre)] ||
    PREFERENCIA_CARGA_POR_DEFECTO;

  const guardarPreferenciaParcialEjercicio = (
    ej: EjercicioState,
    patch: Partial<ReturnType<typeof normalizarPreferenciaCarga>>
  ) => {
    const clave = normalizarNombreParaPreferencia(ej.nombre);
    const actual = preferenciasCarga[clave] || PREFERENCIA_CARGA_POR_DEFECTO;
    const nueva = normalizarPreferenciaCarga({ ...actual, ...patch });
    setPreferenciasCarga((prev) => ({ ...prev, [clave]: nueva }));
    guardarPreferenciaCarga(ej.nombre, nueva).catch(() => undefined);
    return nueva;
  };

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
      const { actualizados, total } = await guardarOrdenEnRutina(
        rutinaId,
        referencias,
        registro?.id
      );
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

  const moverEjercicio = (desde: number, hasta: number) => {
    if (esModoResumen || !registro || desde === hasta) return;
    const actuales =
      ejerciciosStateActualRef.current.length > 0
        ? ejerciciosStateActualRef.current
        : ejerciciosState;
    if (desde < 0 || hasta < 0 || desde >= actuales.length || hasta >= actuales.length) {
      return;
    }
    const indiceActivoPrevio = limitarIndiceEjercicio(
      ejercicioActivoIndexRef.current,
      actuales.length
    );
    const idActivo = actuales[indiceActivoPrevio]?.id;
    const reordenado = reordenarEjercicios(actuales, desde, hasta).map((ej, idx) => ({
      ...ej,
      ordenSesion: idx + 1,
    }));
    ejerciciosStateActualRef.current = reordenado;
    setEjerciciosState(reordenado);
    let nuevoIndice = indiceActivoPrevio;
    if (idActivo) {
      const encontrado = reordenado.findIndex((ej) => ej.id === idActivo);
      if (encontrado >= 0) nuevoIndice = encontrado;
    }
    nuevoIndice = fijarIndiceActivo(nuevoIndice, reordenado.length);
    setFocusTeclado(null);
    guardarDraftAuto(reordenado, notasSesion, nuevoIndice, true);
    programarPersistenciaEstructuraDia(reordenado);

    if (registro.rutina_id) {
      mostrarSnackbar(
        'Orden cambiado solo para hoy',
        () => void guardarOrdenPermanente(reordenado),
        'Guardar en la rutina'
      );
    } else {
      mostrarSnackbar('Orden de la sesión actualizado', () => {
        const restaurado = actuales.map((ej, idx) => ({ ...ej, ordenSesion: idx + 1 }));
        ejerciciosStateActualRef.current = restaurado;
        setEjerciciosState(restaurado);
        const indiceRestaurado = fijarIndiceActivo(indiceActivoPrevio, restaurado.length);
        guardarDraftAuto(restaurado, notasSesion, indiceRestaurado, true);
        programarPersistenciaEstructuraDia(restaurado);
      });
    }
  };

  const aplicarOrdenLista = (idsOrdenados: string[], guardarEnRutina: boolean) => {
    if (esModoResumen || !registro) return;
    const actuales =
      ejerciciosStateActualRef.current.length > 0
        ? ejerciciosStateActualRef.current
        : ejerciciosState;
    const mapa = new Map(actuales.map((ej) => [ej.id, ej]));
    const reordenado = idsOrdenados
      .map((id) => mapa.get(id))
      .filter((ej): ej is EjercicioState => Boolean(ej))
      .map((ej, idx) => ({ ...ej, ordenSesion: idx + 1 }));

    if (reordenado.length !== actuales.length) return;
    const idActivo = actuales[limitarIndiceEjercicio(ejercicioActivoIndexRef.current, actuales.length)]?.id;
    ejerciciosStateActualRef.current = reordenado;
    setEjerciciosState(reordenado);
    const nuevoIndice = idActivo
      ? Math.max(0, reordenado.findIndex((ej) => ej.id === idActivo))
      : 0;
    fijarIndiceActivo(nuevoIndice, reordenado.length);
    setFocusTeclado(null);
    guardarDraftAuto(reordenado, notasSesion, nuevoIndice, true);
    programarPersistenciaEstructuraDia(reordenado);

    if (guardarEnRutina && registro.rutina_id) {
      void guardarOrdenPermanente(reordenado);
    } else if (registro.rutina_id) {
      mostrarSnackbar(
        'Orden cambiado solo para hoy',
        () => void guardarOrdenPermanente(reordenado),
        'Guardar en la rutina'
      );
    } else {
      mostrarSnackbar('Orden de la sesión actualizado');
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
    const etiquetasFijas = new Set(['buena', 'normal', 'alta fatiga']);
    setEjerciciosState((prev) => {
      const next = prev.map((e, i) => {
        if (i !== ejIdx) return e;
        const partes = (e.notaEjercicio || '')
          .split('·')
          .map((p) => p.trim())
          .filter(Boolean);
        const yaEstaba = partes.some((p) => p.toLowerCase() === etiqueta.toLowerCase());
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
      guardarPreferenciaParcialEjercicio(ejObjetivo, { esUnilateral: activar });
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
                        discosPorLado: (serie.carga.discosPorLado || []).map((item) => ({
                          ...item,
                        })),
                      }
                    : undefined),
                pesoI:
                  serie.pesoI !== undefined && serie.pesoI !== ''
                    ? serie.pesoI
                    : serie.peso,
                repsI:
                  serie.repsI !== undefined && serie.repsI !== ''
                    ? serie.repsI
                    : serie.reps,
              }))
            : ej.series,
        };
      });
      guardarDraftAuto(next, notasSesion, ejercicioActivoIndexRef.current, true);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
  };

  const toggleSuperserieConSiguiente = (ejIdx: number) => {
    setEjerciciosState((prev) => {
      const actual = prev[ejIdx];
      const siguiente = prev[ejIdx + 1];
      if (!actual) return prev;
      let next: EjercicioState[];
      if (
        actual.superserieGrupoId &&
        (!siguiente || siguiente.superserieGrupoId === actual.superserieGrupoId)
      ) {
        const gid = actual.superserieGrupoId;
        next = prev.map((ej) =>
          ej.superserieGrupoId === gid ? { ...ej, superserieGrupoId: null } : ej
        );
        mostrarSnackbar('Superserie desenlazada.');
      } else if (siguiente) {
        const gid = actual.superserieGrupoId || siguiente.superserieGrupoId || `ss_${Date.now()}`;
        next = prev.map((ej, idx) =>
          idx === ejIdx || idx === ejIdx + 1 ? { ...ej, superserieGrupoId: gid } : ej
        );
        mostrarSnackbar(`Superserie creada: ${actual.nombre} ↔ ${siguiente.nombre}`);
      } else {
        return prev;
      }
      guardarDraftAuto(next, notasSesion, ejIdx, true);
      return next;
    });
  };

  const cambiarModoCardio = (
    cambio: Partial<Pick<EjercicioState, 'modoTiempo' | 'modoMetricaCardio'>>
  ) => {
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => (i === indexValido ? { ...ej, ...cambio } : ej));
      guardarDraftAuto(next);
      return next;
    });
  };

  const aplicarModoCarga = (modo: TipoCarga) => {
    const ej = ejerciciosState[indexValido];
    if (!ej) return;
    const preferencia = guardarPreferenciaParcialEjercicio(ej, { tipo: modo });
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
    const ej = ejerciciosState[indexValido];
    if (ej) guardarPreferenciaParcialEjercicio(ej, { modoReps: modo });
    setEjerciciosState((prev) => {
      const next = prev.map((item, i) =>
        i === indexValido ? { ...item, modoReps: modo } : item
      );
      guardarDraftAuto(next);
      return next;
    });
  };

  const cambiarCampoSerie = (
    ejIndex: number,
    sIndex: number,
    campo: keyof SerieEjecucion,
    val: any
  ) => {
    cancelarAutoAvance();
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
              id: generarIdTemporal(),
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
      guardarDraftAuto(next, notasSesion, ejercicioActivoIndexRef.current, true);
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
          id: generarIdTemporal(),
          completado: false,
          estado: 'normal',
          drops: sTarget.drops.map((d) => ({ ...d })),
        };
        const nuevasSeries = [...ej.series];
        nuevasSeries.splice(sIndex + 1, 0, copia);
        return { ...ej, series: nuevasSeries };
      });
      guardarDraftAuto(next, notasSesion, ejercicioActivoIndexRef.current, true);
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
              nuevosDrops = [
                { orden: 1, kg: calcularKgSugeridoDrop(s.peso || '0'), reps: '', rir: '' },
              ];
            }
            return { ...s, esDropset: nuevoTiene, drops: nuevosDrops };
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
          series: ej.series.map((s, sj) =>
            sj !== sIndex
              ? s
              : {
                  ...s,
                  drops: s.drops.map((d, di) =>
                    di === dropIndex ? { ...d, [campo]: val } : d
                  ),
                }
          ),
        };
      });
      guardarDraftAuto(next);
      return next;
    });
  };

  /** Completa una serie con auto-relleno inteligente, insignia en vivo, superserie y descanso automático. */
  const toggleCompletarSerie = (ejIndex: number, sIndex: number) => {
    cancelarAutoAvance();
    const ejActual = ejerciciosState[ejIndex];
    const s = ejActual?.series[sIndex];
    if (!ejActual || !s) return;

    const marcandoHecha = !s.completado || s.estado === 'no_hecha';
    if (marcandoHecha && s.esDropset && s.drops.length > 0) {
      const dropIncompleto = s.drops.find(
        (d) => !d.reps || d.reps.trim() === '' || Number(d.reps) <= 0
      );
      if (dropIncompleto) {
        mostrarMensaje(
          'Drop incompleto',
          `El Drop #${dropIncompleto.orden} no tiene repeticiones. Complétalo o quítalo antes de confirmar la serie.`
        );
        return;
      }
    }

    const hist =
      historialMap[claveHistorialEjercicio(ejActual.nombre)] ??
      historialMap[ejActual.nombre];
    let serieCompletada = { ...s };

    // Auto-relleno inteligente ("1-Tap Complete") si la serie está vacía y hay referencia previa
    if (marcandoHecha && preferenciasUI.autoRellenoPrevia && !ejActual.esCardio) {
      const sinPeso = !s.peso && !(s.carga?.tipo === 'placas' && (s.carga.placas || 0) > 0);
      const sinReps = !s.reps;
      if (sinPeso && sinReps) {
        const refPrev = sIndex > 0 ? ejActual.series[sIndex - 1] : null;
        const refHist = hist?.series[sIndex] ?? hist?.series[0] ?? null;
        if (refPrev && (refPrev.peso || refPrev.reps || (refPrev.carga?.placas || 0) > 0)) {
          serieCompletada = {
            ...serieCompletada,
            peso: refPrev.peso || '',
            reps: refPrev.reps || '',
            pesoI: ejActual.esUnilateral ? refPrev.pesoI || refPrev.peso : '',
            repsI: ejActual.esUnilateral ? refPrev.repsI || refPrev.reps : '',
            carga: refPrev.carga ? { ...refPrev.carga } : serieCompletada.carga,
            cargaI: refPrev.cargaI ? { ...refPrev.cargaI } : serieCompletada.cargaI,
          };
        } else if (refHist && (refHist.peso || refHist.reps || (refHist.carga?.placas || 0) > 0)) {
          serieCompletada = {
            ...serieCompletada,
            peso: refHist.peso || '',
            reps: refHist.reps || '',
            pesoI: ejActual.esUnilateral ? refHist.pesoI || refHist.peso : '',
            repsI: ejActual.esUnilateral ? refHist.repsI || refHist.reps : '',
            carga: refHist.carga ? { ...refHist.carga } : serieCompletada.carga,
            cargaI: refHist.cargaI ? { ...refHist.cargaI } : serieCompletada.cargaI,
          };
        }
      }
    }

    serieCompletada.completado = marcandoHecha;
    serieCompletada.estado =
      marcandoHecha && s.estado === 'no_hecha' ? 'normal' : s.estado;

    const next = ejerciciosState.map((ej, index) =>
      index !== ejIndex
        ? ej
        : {
            ...ej,
            series: ej.series.map((serie, indexSerie) =>
              indexSerie !== sIndex ? serie : serieCompletada
            ),
          }
    );

    ejerciciosStateActualRef.current = next;
    setEjerciciosState(next);
    guardarDraftAuto(next, notasSesion, ejIndex, true);

    if (!marcandoHecha) return;

    vibrarExito();

    // 1. Verificar si pertenece a una superserie: alternar hacia el compañero si tiene series pendientes
    const gid = ejActual.superserieGrupoId;
    if (gid) {
      const companeroIdx = next.findIndex(
        (ej, idx) =>
          idx !== ejIndex &&
          ej.superserieGrupoId === gid &&
          ej.series.some((sr) => !sr.completado && sr.estado !== 'no_hecha')
      );
      if (companeroIdx >= 0) {
        const comp = next[companeroIdx];
        const compSerieIdx = comp.series.findIndex(
          (sr) => !sr.completado && sr.estado !== 'no_hecha'
        );
        const esSegundoDelPar = companeroIdx < ejIndex;
        if (!esSegundoDelPar) {
          // A1 -> A2 inmediatamente sin descanso largo
          autoAvanceTimerRef.current = setTimeout(() => {
            fijarIndiceActivo(companeroIdx, next.length);
            guardarDraftAuto(next, notasSesion, companeroIdx);
          }, 320);
          mostrarSnackbar(`Superserie → ${comp.nombre} (serie ${compSerieIdx + 1})`);
          return;
        }
        // A2 -> volver a A1 y lanzar descanso de ronda
        if (preferenciasUI.descansoAutoActivo) {
          const prefComp = obtenerPreferenciaEjercicio(ejActual);
          const duracion = inferirDescansoSugerido({
            nombreEjercicio: ejActual.nombre,
            esCardio: ejActual.esCardio,
            estadoSerie: serieCompletada.estado,
            preferencia: prefComp,
            defaultSegundos: preferenciasUI.descansoDefaultSegundos,
          });
          if (duracion > 0) {
            setEstadoDescanso(
              crearEstadoDescanso(
                duracion,
                ejActual.nombre,
                `${comp.nombre} · Serie ${compSerieIdx + 1}`
              )
            );
          }
        }
        autoAvanceTimerRef.current = setTimeout(() => {
          fijarIndiceActivo(companeroIdx, next.length);
          guardarDraftAuto(next, notasSesion, companeroIdx);
        }, 420);
        return;
      }
    }

    // 2. Verificar si quedan series en el ejercicio actual
    const siguientePendienteLocal = next[ejIndex].series.findIndex(
      (sr) => !sr.completado && sr.estado !== 'no_hecha'
    );

    if (preferenciasUI.descansoAutoActivo) {
      const hayMasEnSesion = next.some((ej) =>
        ej.series.some((sr) => !sr.completado && sr.estado !== 'no_hecha')
      );
      if (hayMasEnSesion) {
        const prefEj = obtenerPreferenciaEjercicio(ejActual);
        const duracion = inferirDescansoSugerido({
          nombreEjercicio: ejActual.nombre,
          esCardio: ejActual.esCardio,
          estadoSerie: serieCompletada.estado,
          preferencia: prefEj,
          defaultSegundos: preferenciasUI.descansoDefaultSegundos,
        });
        if (duracion > 0) {
          const etiquetaSig =
            siguientePendienteLocal >= 0
              ? `Serie ${siguientePendienteLocal + 1} de ${next[ejIndex].series.length}`
              : (() => {
                  const sigEj = next.findIndex(
                    (ej, i) =>
                      i !== ejIndex &&
                      ej.series.some((sr) => !sr.completado && sr.estado !== 'no_hecha')
                  );
                  return sigEj >= 0 ? next[sigEj].nombre : undefined;
                })();
          setEstadoDescanso(
            crearEstadoDescanso(duracion, ejActual.nombre, etiquetaSig)
          );
        }
      }
    }

    // 3. Auto-avance suave al siguiente ejercicio pendiente al terminar el bloque actual
    if (siguientePendienteLocal < 0 && preferenciasUI.autoAvanceEjercicio) {
      const siguienteBloqueIdx = next.findIndex(
        (ej, i) =>
          i > ejIndex && ej.series.some((sr) => !sr.completado && sr.estado !== 'no_hecha')
      );
      const destinoIdx =
        siguienteBloqueIdx >= 0
          ? siguienteBloqueIdx
          : next.findIndex(
              (ej, i) =>
                i !== ejIndex &&
                ej.series.some((sr) => !sr.completado && sr.estado !== 'no_hecha')
            );
      if (destinoIdx >= 0) {
        autoAvanceTimerRef.current = setTimeout(() => {
          fijarIndiceActivo(destinoIdx, next.length);
          guardarDraftAuto(next, notasSesion, destinoIdx);
        }, 650);
      }
    }
  };

  /* FUNCIONES DEL TECLADO INTELIGENTE */
  const pasarASiguienteSerie = (ejIdx: number, sIdx: number) => {
    const ej = ejerciciosState[ejIdx];
    if (!ej) {
      setFocusTeclado(null);
      return;
    }
    if (sIdx + 1 < ej.series.length) {
      setFocusTeclado({
        ejIdx,
        sIdx: sIdx + 1,
        campo: detectarCardio(ej.nombre, ej.esCardio) ? 'tiempo' : 'peso',
      });
    } else if (ejIdx + 1 < ejerciciosState.length) {
      seleccionarEjercicioActivo(ejIdx + 1);
      const siguiente = ejerciciosState[ejIdx + 1];
      setFocusTeclado({
        ejIdx: ejIdx + 1,
        sIdx: 0,
        campo: detectarCardio(siguiente.nombre, siguiente.esCardio) ? 'tiempo' : 'peso',
      });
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
      else if (campo === 'metricaCardio')
        setFocusTeclado({ ejIdx, sIdx, campo: 'intensidad' });
      else pasarASiguienteSerie(ejIdx, sIdx);
      return;
    }
    if (dropIdx !== undefined) {
      if (campo === 'peso') setFocusTeclado({ ejIdx, sIdx, campo: 'reps', dropIdx });
      else if (campo === 'reps') setFocusTeclado({ ejIdx, sIdx, campo: 'rir', dropIdx });
      else {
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
      if (campo === 'peso') setFocusTeclado({ ejIdx, sIdx, campo: 'reps' });
      else if (campo === 'reps') setFocusTeclado({ ejIdx, sIdx, campo: 'pesoI' });
      else if (campo === 'pesoI') setFocusTeclado({ ejIdx, sIdx, campo: 'repsI' });
      else if (campo === 'repsI') {
        const serie = ej.series[sIdx];
        setFocusTeclado({
          ejIdx,
          sIdx,
          campo:
            serie?.tieneParciales || (serie?.repsParciales && serie.repsParciales > 0)
              ? 'parciales'
              : 'rir',
        });
      } else if (campo === 'parciales') setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
      else pasarASiguienteSerie(ejIdx, sIdx);
      return;
    }
    if (campo === 'peso') setFocusTeclado({ ejIdx, sIdx, campo: 'reps' });
    else if (campo === 'reps') {
      const serie = ej.series[sIdx];
      setFocusTeclado({
        ejIdx,
        sIdx,
        campo:
          serie?.tieneParciales || (serie?.repsParciales && serie.repsParciales > 0)
            ? 'parciales'
            : 'rir',
      });
    } else if (campo === 'parciales') setFocusTeclado({ ejIdx, sIdx, campo: 'rir' });
    else {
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
    if (campo === 'metricaCardio')
      return serie[campoMetricaCardio(ej.modoMetricaCardio)] || '';
    if (campo === 'intensidad') return serie.intensidad || '';
    const modoCarga = ej ? resolverModoCargaEjercicio(ej) : 'kg';
    if (campo === 'parciales') return serie.repsParciales ? String(serie.repsParciales) : '';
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
    if (campo === 'peso' && modoCarga === 'placas')
      return String(serie.carga?.placas || 0);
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
      const clave =
        campo === 'tiempo'
          ? 'tiempoCardio'
          : campo === 'intensidad'
          ? 'intensidad'
          : campoMetricaCardio(ej.modoMetricaCardio);
      return (sIdx > 0 ? ej.series[sIdx - 1]?.[clave] : undefined) || hist?.series[sIdx]?.[clave];
    }
    if (campo === 'peso' || campo === 'pesoI') {
      const modoActual = resolverModoCargaEjercicio(ej);
      const cargaSerieAnterior =
        campo === 'pesoI' ? ej.series[sIdx - 1]?.cargaI : ej.series[sIdx - 1]?.carga;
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

  const actualizarCargaDesdeTeclado = (carga: CargaSerie, pesoKg: number | null) => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx, campo } = focusTeclado;
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    guardarPreferenciaParcialEjercicio(ej, { tipo: carga.tipo });
    const esIzquierdo = campo === 'pesoI';
    setEjerciciosState((prev) => {
      const next = prev.map((item, i) =>
        i !== ejIdx
          ? item
          : {
              ...item,
              series: item.series.map((serie, j) =>
                j !== sIdx
                  ? serie
                  : {
                      ...serie,
                      [esIzquierdo ? 'cargaI' : 'carga']: carga,
                      [esIzquierdo ? 'pesoI' : 'peso']:
                        pesoKg == null ? '' : String(pesoKg),
                    }
              ),
            }
      );
      guardarDraftAuto(next);
      return next;
    });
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
        const next = prev.map((item, i) =>
          i !== ejIdx
            ? item
            : {
                ...item,
                series: item.series.map((s, sj) =>
                  sj !== sIdx
                    ? s
                    : { ...s, repsParciales: finalReps, tieneParciales: finalReps > 0 }
                ),
              }
        );
        guardarDraftAuto(next);
        return next;
      });
      return;
    }
    if (dropIdx !== undefined) {
      cambiarCampoDrop(ejIdx, sIdx, dropIdx, (campo === 'peso' ? 'kg' : campo) as any, nuevoValor);
      return;
    }
    if (
      (campo === 'peso' || campo === 'pesoI') &&
      resolverModoCargaEjercicio(ej) === 'placas'
    ) {
      const preferencia = obtenerPreferenciaEjercicio(ej);
      const placas = Math.max(0, parseInt(nuevoValor.replace(',', '.'), 10) || 0);
      const carga: CargaSerie = { tipo: 'placas', placas };
      actualizarCargaDesdeTeclado(carga, calcularKgDesdeCarga(carga, preferencia));
      return;
    }
    const campoReal =
      campo === 'tiempo'
        ? 'tiempoCardio'
        : campo === 'metricaCardio'
        ? campoMetricaCardio(ej.modoMetricaCardio)
        : campo;
    cambiarCampoSerie(ejIdx, sIdx, campoReal, nuevoValor);
  };

  const actualizarRangoDesdeTeclado = (repsMin?: number, repsMax?: number) => {
    if (!focusTeclado) return;
    const { ejIdx, sIdx } = focusTeclado;
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) =>
        i !== ejIdx
          ? ej
          : {
              ...ej,
              modoReps: repsMin != null || repsMax != null ? 'rango' : ej.modoReps,
              series: ej.series.map((serie, j) =>
                j !== sIdx ? serie : { ...serie, repsMin, repsMax }
              ),
            }
      );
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
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) =>
        i !== ejIndex || ej.series.length === 1
          ? ej
          : { ...ej, series: ej.series.filter((_, sj) => sj !== sIndex) }
      );
      guardarDraftAuto(next, notasSesion, ejercicioActivoIndexRef.current, true);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
    mostrarSnackbar(`Serie #${sIndex + 1} eliminada`, () => {
      setEjerciciosState((prev) => {
        const next = prev.map((ej, i) => {
          if (i !== ejIndex) return ej;
          const nuevas = [...ej.series];
          nuevas.splice(sIndex, 0, s);
          return { ...ej, series: nuevas };
        });
        guardarDraftAuto(next, notasSesion, ejercicioActivoIndexRef.current, true);
        programarPersistenciaEstructuraDia(next);
        return next;
      });
    });
  };

  const aplicarSeriesHistorial = (ejIndex: number, sesion: SesionHistorialEjercicio) => {
    const seriesOrigen = sesion.series.some((s) => s.estado !== 'no_hecha')
      ? sesion.series.filter((s) => s.estado !== 'no_hecha')
      : sesion.series;
    if (!seriesOrigen.length) return;
    setEjerciciosState((prev) => {
      const next = prev.map((ej, i) => {
        if (i !== ejIndex) return ej;
        const preferencia = obtenerPreferenciaEjercicio(ej);
        const esUniAplicado =
          !sesion.esCardio && Boolean(sesion.esUnilateral || ej.esUnilateral);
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
            esDropset: Boolean(historica.esDropset || historica.drops.length > 0),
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
          modoTiempo: (seriesOrigen[0]?.tiempoCardio?.includes(':')
            ? 'mmss'
            : 'min') as ModoTiempoCardio,
          modoMetricaCardio:
            sesion.series[0]?.modoMetricaCardio || inferirModoCardio(nuevasSeries[0]),
          modoKg: inferirTipoCargaDesdeSeries(nuevasSeries),
          series: nuevasSeries,
        };
      });
      guardarDraftAuto(next, notasSesion, ejIndex, true);
      programarPersistenciaEstructuraDia(next);
      return next;
    });
    mostrarSnackbar(
      `Series copiadas desde tu sesión del ${sesion.fecha.split('-').reverse().join('/')}.`
    );
  };

  const abrirPrevia = (ejIdx: number) => {
    const ej = ejerciciosState[ejIdx];
    if (!ej) return;
    setPreviaEjercicio({ ejIdx, nombre: ej.nombre });
  };

  const abrirReemplazo = (ejIdx: number) => {
    setSheetActivo({ tipo: 'reemplazo_menu', ejIdx });
  };

  const elegirModoReemplazo = (ejIdx: number, modo: 'solo_hoy' | 'rutina') => {
    setSheetActivo(null);
    setSelectorIntercambio({ ejIdx, modo });
  };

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
        i !== ejIdx && e.nombre.trim().toLowerCase() === nombreNuevoLimpio.toLowerCase()
    );
    if (yaExiste) {
      mostrarMensaje(
        'Ejercicio ya presente',
        `"${nombreNuevoLimpio}" ya está en este entrenamiento.`
      );
      return;
    }
    const histNuevo = await cargarHistoricoEjercicioIndividual(
      nombreNuevoLimpio,
      registro?.fecha,
      registro?.id
    );
    if (histNuevo) {
      const clave = claveHistorialEjercicio(nombreNuevoLimpio);
      setHistorialMap((prev) => ({ ...prev, [clave]: histNuevo }));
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
    const idEjercicio = esIdTemporal(ejActual.id) ? generarIdTemporal() : ejActual.id;
    const ejercicioNuevo: EjercicioState = {
      ...ejActual,
      id: idEjercicio,
      nombre: nombreNuevoLimpio,
      esUnilateral: esUnilateralNuevo,
      esCardio: esCardioNuevo,
      modoTiempo: 'min',
      modoMetricaCardio: 'velocidad',
      series: seriesNuevas,
      modoKg:
        modo === 'rutina'
          ? inferirTipoCargaDesdeSeries(seriesNuevas)
          : preferenciaNueva.tipo,
      modoReps:
        preferenciaNueva.modoReps ||
        (seriesNuevas.some((serie) => serie.repsMin || serie.repsMax) ? 'rango' : 'reps'),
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
      guardarDraftAuto(nuevoEjerciciosState, notasSesion, ejIdx, true);
      mostrarSnackbar(
        `"${nombreNuevoLimpio}" sustituye a "${nombreOriginal}" solo por hoy`,
        () => {
          setEjerciciosState((prev) => {
            if (prev[ejIdx]?.id !== ejercicioNuevo.id) return prev;
            const restaurado = [...prev];
            restaurado[ejIdx] = ejActual;
            guardarDraftAuto(restaurado, notasSesion, ejIdx, true);
            return restaurado;
          });
        }
      );
      return;
    }
    setSheetActivo({
      tipo: 'confirm_permanente',
      data: {
        ejIdx,
        nombreOriginal,
        nombreRutinaOriginal:
          ejActual.sustitucion_alcance === 'solo_hoy' && ejActual.sustituye_a_nombre
            ? ejActual.sustituye_a_nombre
            : nombreOriginal,
        nuevoNombre: nombreNuevoLimpio,
        ejercicioAnterior: ejActual,
        ejercicioNuevo,
      },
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
    const duplicado = ejerciciosState.some(
      (item) => item.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase()
    );
    if (duplicado && !permitirDuplicado) {
      setSheetActivo({
        tipo: 'confirm_duplicado',
        data: { nombre: nombreLimpio, modo, posicion },
      });
      return;
    }
    try {
      const historial = await cargarHistoricoEjercicioIndividual(
        nombreLimpio,
        registro.fecha,
        registro.id
      );
      if (historial) {
        setHistorialMap((prev) => ({
          ...prev,
          [claveHistorialEjercicio(nombreLimpio)]: historial,
        }));
      }
      const preferencia =
        (await leerPreferenciasCarga())[normalizarNombreParaPreferencia(nombreLimpio)] ||
        PREFERENCIA_CARGA_POR_DEFECTO;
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
            reps:
              serie.repsMin && serie.repsMax && serie.repsMin !== serie.repsMax
                ? ''
                : serie.reps || '',
            repsMin: serie.repsMin,
            repsMax: serie.repsMax,
            pesoI: serie.pesoI || '',
            repsI: serie.repsI || '',
            carga: serie.carga || crearCargaInicial(preferencia),
            cargaI:
              serie.cargaI || (esUnilateralNuevo ? crearCargaInicial(preferencia) : undefined),
            rir: serie.rir || '',
            repsParciales: serie.repsParciales || 0,
            tieneParciales: Boolean(serie.repsParciales),
            esDropset: Boolean(serie.esDropset),
            esRestPause: Boolean(serie.esRestPause),
            drops: (serie.drops || []).map((drop: any) => ({
              ...drop,
              kg: String(drop.kg || ''),
            })),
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
        modoReps:
          preferencia.modoReps ||
          (seriesBase.some((serie) => serie.repsMin || serie.repsMax) ? 'rango' : 'reps'),
      };

      if (modo === 'rutina') {
        if (!registro.rutina_id) {
          throw new Error(
            'Este entrenamiento no está vinculado a una rutina para guardar el ejercicio de forma permanente.'
          );
        }
        const referencia = seriesBase[0];
        await agregarEjercicioARutina(
          registro.rutina_id,
          {
            nombre: nombreParaGuardar,
            series: seriesBase.length,
            repeticiones: numeroONull(referencia?.reps),
            peso: numeroONull(referencia?.peso),
            repsMin: referencia?.repsMin ?? numeroONull(referencia?.reps),
            repsMax: referencia?.repsMax ?? numeroONull(referencia?.reps),
            detalles_json: serializarSeries(newEjercicio, indexInsercion + 1),
          },
          indexInsercion,
          registro.id
        );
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
      const conOrden = nextState.map((item, index) => ({
        ...item,
        ordenSesion: index + 1,
      }));
      setEjerciciosState(conOrden);
      const foco = conOrden.findIndex((item) => item.id === newEjercicio.id);
      fijarIndiceActivo(foco, conOrden.length);
      setFocusTeclado(null);
      guardarDraftAuto(conOrden, notasSesion, foco, true);
      programarPersistenciaEstructuraDia(conOrden);

      if (modo === 'solo_hoy') {
        mostrarSnackbar(
          `“${nombreLimpio}” añadido a esta sesión`,
          () => {
            const rutinaId = registro.rutina_id;
            if (!rutinaId) {
              mostrarMensaje('No disponible', 'Esta sesión no está vinculada a una rutina.');
              return;
            }
            void agregarEjercicioARutina(
              rutinaId,
              {
                nombre: nombreLimpio,
                series: seriesBase.length,
                repeticiones: numeroONull(seriesBase[0]?.reps),
                peso: numeroONull(seriesBase[0]?.peso),
                repsMin: seriesBase[0]?.repsMin ?? numeroONull(seriesBase[0]?.reps),
                repsMax: seriesBase[0]?.repsMax ?? numeroONull(seriesBase[0]?.reps),
                detalles_json: JSON.stringify(
                  seriesBase.map((serie) => ({
                    carga: serie.carga || null,
                    cargaI: serie.cargaI || null,
                    repsMin: serie.repsMin ?? null,
                    repsMax: serie.repsMax ?? null,
                    origenSesion: 'rutina',
                  }))
                ),
              },
              indexInsercion,
              registro.id
            )
              .then(() => {
                const actualizado = ejerciciosStateActualRef.current.map((item) =>
                  item.id === newEjercicio.id
                    ? { ...item, origenSesion: 'rutina' as const }
                    : item
                );
                ejerciciosStateActualRef.current = actualizado;
                setEjerciciosState(actualizado);
                guardarDraftAuto(actualizado);
                mostrarSnackbar(`“${nombreLimpio}” guardado en la rutina`);
              })
              .catch((error) =>
                mostrarMensaje('No se pudo guardar', error?.message || 'Inténtalo de nuevo.')
              );
          },
          'Guardar en la rutina'
        );
      } else {
        mostrarSnackbar(`“${nombreLimpio}” añadido a la sesión y a la rutina`);
      }
    } catch (error: any) {
      mostrarMensaje(
        'No se pudo añadir el ejercicio',
        error?.message || 'Inténtalo de nuevo.'
      );
    }
  };

  const consolidarCambioPermanente = (conf: ConfirmacionPermanenteData) => {
    const { ejIdx, nombreOriginal, nuevoNombre, ejercicioAnterior, ejercicioNuevo } = conf;
    const nuevoEjerciciosState = ejerciciosState.map((ejercicio, index) =>
      index === ejIdx ? ejercicioNuevo : ejercicio
    );
    setEjerciciosState(nuevoEjerciciosState);
    guardarDraftAuto(nuevoEjerciciosState, notasSesion, ejIdx, true);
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
        ).catch((err) => console.warn('Error reemplazando ejercicio en rutina:', err));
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
          guardarDraftAuto(restaurado, notasSesion, ejIdx, true);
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
    guardarDraftAuto(nextState, notasSesion, siguienteIndice, true);
    mostrarSnackbar(`"${ejEliminado.nombre}" eliminado`, () => {
      const restaurado: EjercicioState[] = [...nextState];
      restaurado.splice(ejIdx, 0, ejEliminado);
      const restauradoOrdenado = restaurado.map((ejercicio, index) => ({
        ...ejercicio,
        ordenSesion: index + 1,
      }));
      const indiceRestaurado = limitarIndiceEjercicio(
        indiceAnterior,
        restauradoOrdenado.length
      );
      setEjerciciosState(restauradoOrdenado);
      fijarIndiceActivo(indiceRestaurado, restaurado.length);
      guardarDraftAuto(restauradoOrdenado, notasSesion, indiceRestaurado, true);
    });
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
      setSheetActivo({
        tipo: 'confirm_eliminar',
        data: {
          ejIdx,
          nombre: ejEliminado.nombre,
          mensaje:
            ejEliminado.origenSesion === 'solo_hoy'
              ? 'Este ejercicio tiene series completadas. ¿Quieres quitarlo de todas formas?'
              : 'Este ejercicio pertenece a la rutina. Se quitará solo de esta sesión; no se borrarán sesiones pasadas ni futuras.',
        },
      });
      return;
    }
    quitarEjercicioYGuardar(ejIdx);
  };

  const abrirResumenConfirmacion = async () => {
    if (selectorRecienCerrado()) return;
    cancelarAutoAvance();
    await flushBorradorSesion();
    let segs = 0;
    if (estadoTimer) {
      if (!estadoTimer.pausado) {
        const pausado = await alternarPausaTimer(estadoTimer);
        setEstadoTimer(pausado);
        segs = calcularSegundosTranscurridos(pausado);
        await emitirCambioSesionActiva();
      } else {
        segs = calcularSegundosTranscurridos(estadoTimer);
      }
    }
    setSegundosResumen(segs);
    setResumenVisible(true);
  };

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
      await emitirCambioSesionActiva();
    }
  };

  const guardarSesionFinal = () =>
    seguro(async () => {
      setGuardando(true);
      try {
        await flushBorradorSesion();
        const segundosFinales = Math.max(
          segundosResumen,
          estadoTimer ? calcularSegundosTranscurridos(estadoTimer) : 0
        );
        setSegundosResumen(segundosFinales);
        if (segundosFinales > 0) {
          try {
            await AsyncStorage.setItem(
              `rutinia_duracion_${registro.id}`,
              segundosFinales.toString()
            );
          } catch {}
        }
        if (syncDiaTimerRef.current) {
          clearTimeout(syncDiaTimerRef.current);
          syncDiaTimerRef.current = null;
        }

        const existentes: {
          id: string;
          orden: number;
          datos: Parameters<typeof actualizarEjecucionEjercicio>[1];
        }[] = [];
        const nuevos: {
          orden: number;
          datos: Parameters<typeof crearEjercicioRegistroSesion>[0];
        }[] = [];

        ejerciciosState.forEach((ej, idx) => {
          const payload = construirPayloadEjercicio(ej, idx);
          const comunes = {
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
          if (esIdTemporal(ej.id)) {
            nuevos.push({ orden: idx, datos: { registroId: registro.id, ...comunes } });
          } else {
            existentes.push({ id: ej.id, orden: idx, datos: comunes });
          }
        });

        const planNombreFinal =
          registro.plan_nombre || registro.planes_entrenamiento?.nombre || null;
        const rutinaNombreFinal =
          registro.rutina_nombre || registro.rutinas?.nombre || null;
        const planIdFinal =
          registro.plan_id || registro.planes_entrenamiento?.id || null;
        const notasEjercicios = ejerciciosState.map((ej) => ({
          nombre: ej.nombre,
          nota: ej.notaEjercicio,
        }));

        try {
          const { idsConservados, idsConOrden, limpiezaSegura } =
            await persistirLoteEjerciciosSesion(existentes, nuevos);
          if (limpiezaSegura) {
            await eliminarEjerciciosObsoletos(registro.id, idsConservados);
          }
          await actualizarOrdenEjerciciosRegistro(idsConOrden);
          await actualizarEstadoRegistro(registro.id, {
            completado: true,
            plan_id: planIdFinal,
            plan_nombre: planNombreFinal,
            rutina_nombre: rutinaNombreFinal,
          });
          await guardarNotaSesion(registro.id, '', segundosFinales);
          await sincronizarNotasEjercicios(registro.id, notasEjercicios);

          await limpiarSesionActiva(registro.id);
          setResumenVisible(false);
          onGuardado();
          onClose();
          mostrarMensaje(
            '¡Entrenamiento Guardado!',
            `Se registró el progreso del día ${nombreDia(fecha)}.`
          );
        } catch (err) {
          if (esErrorDeRed(err)) {
            await encolarSesionOffline({
              registroId: registro.id,
              fecha: registro.fecha,
              segundosFinales,
              planId: planIdFinal,
              planNombre: planNombreFinal,
              rutinaNombre: rutinaNombreFinal,
              existentes,
              nuevos,
              notasEjercicios,
              creadoEn: Date.now(),
            });
            await limpiarSesionActiva(registro.id);
            setResumenVisible(false);
            onGuardado();
            onClose();
            mostrarMensaje(
              'Guardado en el dispositivo',
              'No había buena conexión. Se sincronizará automáticamente cuando vuelvas a tener red.'
            );
            return;
          }
          throw err;
        }
      } finally {
        setGuardando(false);
      }
    });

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

    const loteExistentes = ejerciciosActualizados
      .map((ej, idx) => ({ ej, idx }))
      .filter(({ ej }) => cambiosPorId.has(ej.id) && !ej.id.includes('.'))
      .map(({ ej, idx }) => {
        const payload = construirPayloadEjercicio(ej, idx);
        return {
          id: ej.id,
          orden: idx,
          datos: {
            nombre: payload.nombreConDetalle,
            series: payload.numSeriesTotal,
            repeticiones: payload.repsPrimera,
            peso: payload.pesoPrimero,
            completado: payload.todasCompletadas,
            reps_parciales: payload.totalParciales,
            drops: payload.allDrops,
            detalles_json: serializarSeries(ej, ej.ordenSesion || payload.ordenSesion),
          },
        };
      });

    if (loteExistentes.length > 0) {
      await persistirLoteEjerciciosSesion(loteExistentes, []);
    }
    await sincronizarNotasEjercicios(
      registro.id,
      ejerciciosActualizados.map((ej) => ({ nombre: ej.nombre, nota: ej.notaEjercicio }))
    );
    await guardarNotaSesion(registro.id, edicion.notasSesion, segundosResumen);
    setEjerciciosState(ejerciciosActualizados);
    setNotasSesion(edicion.notasSesion);
  };

  const descartarSesion = () =>
    seguro(async () => {
      await limpiarSesionActiva(registro.id);
      setResumenVisible(false);
      onClose();
      mostrarMensaje(
        'Entrenamiento terminado',
        'La sesión se cerró sin guardarse en tu historial.'
      );
    });

  const cerrarModal = () => {
    if (selectorRecienCerrado()) return;
    cancelarAutoAvance();
    void flushBorradorSesion();
    onClose();
  };

  const preferenciaActiva = ejActivo
    ? obtenerPreferenciaEjercicio(ejActivo)
    : PREFERENCIA_CARGA_POR_DEFECTO;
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
    configuracionCargaModal !== null
      ? ejerciciosState[configuracionCargaModal.ejIdx]
      : null;
  const tipoConfig = ejercicioConfig
    ? configuracionCargaModal?.tipo || resolverModoCargaEjercicio(ejercicioConfig)
    : 'kg';

  const nombreRutinaVisible =
    registro.rutina_nombre || registro.rutinas?.nombre || 'Entrenamiento del Día';
  const nombrePlanVisible =
    registro.plan_nombre || registro.planes_entrenamiento?.nombre || null;
  const diaTexto = nombreDia(fecha);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={Platform.OS === 'web'}
      onRequestClose={() => {
        if (selectorIntercambio) {
          if (selectorAtrasRef.current) selectorAtrasRef.current();
          else cerrarSelectorIntercambio();
          return;
        }
        cerrarModal();
      }}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={
            Platform.OS === 'ios'
              ? 'padding'
              : Platform.OS === 'android'
              ? 'height'
              : undefined
          }
          style={{ flex: 1 }}
          keyboardVerticalOffset={0}
        >
          <FondoPantalla variante="negro_gradiente">
            {esModoResumen && !resumenVisible ? (
              <PantallaCargaResumen
                onClose={cerrarModal}
                topInset={topInset}
                gutter={gutter}
              />
            ) : esModoResumen ? null : (
              <View
                style={{
                  flex: 1,
                  paddingTop: isLandscape
                    ? Math.max(topInset, 6)
                    : Math.max(topInset, Platform.OS === 'ios' ? 44 : 16),
                }}
              >
                {enLobby ? (
                  <LobbyPreEntrenamiento
                    visible={visible}
                    fechaTexto={diaTexto}
                    nombreRutina={nombreRutinaVisible}
                    ejercicios={ejerciciosState}
                    totalSeriesEnSesion={totalSeriesEnSesion}
                    historialMap={historialMap}
                    cargandoHistorial={cargandoHistorial}
                    claveHistorialFn={claveHistorialEjercicio}
                    contentMaxWidth={contentMaxWidth}
                    gutter={gutter}
                    barBottomPadding={barBottomPadding}
                    onClose={cerrarModal}
                    onIniciar={iniciarEntrenamiento}
                  />
                ) : (
                  <View
                    style={{
                      flex: 1,
                      width: '100%',
                      maxWidth: contentMaxWidth,
                      alignSelf: 'center',
                      position: 'relative',
                    }}
                  >
                    <CronometroSesionHUD
                      visible={visible && !enLobby}
                      estadoTimer={estadoTimer}
                      nombrePlan={nombrePlanVisible}
                      nombreRutina={nombreRutinaVisible}
                      diaTexto={diaTexto}
                      totalSeriesEnSesion={totalSeriesEnSesion}
                      totalSeriesCompletadas={totalSeriesCompletadas}
                      modoCompactoHero={preferenciasUI.modoCompactoHero}
                      gutter={gutter}
                      onToggleCompactoHero={toggleCompactoHero}
                      onMinimizar={cerrarModal}
                      onTogglePausa={togglePausaTimer}
                      onTerminar={abrirResumenConfirmacion}
                    />

                    {/* Barra de descanso superior cuando el teclado está abierto */}
                    {Boolean(focusTeclado) && (
                      <BarraDescansoFlotante
                        estado={estadoDescanso}
                        posicionSuperior
                        onAjustar={(delta) =>
                          setEstadoDescanso((prev) =>
                            prev ? ajustarEstadoDescanso(prev, delta) : null
                          )
                        }
                        onSaltar={() => setEstadoDescanso(null)}
                        onFinalizar={() => setEstadoDescanso(null)}
                        onCambiarDuracionFavorita={(seg) => {
                          if (ejActivo) {
                            guardarPreferenciaParcialEjercicio(ejActivo, {
                              descansoSegundos: seg,
                            });
                          }
                          if (seg === 0) setEstadoDescanso(null);
                          else if (ejActivo) {
                            setEstadoDescanso(crearEstadoDescanso(seg, ejActivo.nombre));
                          }
                        }}
                      />
                    )}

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
                        onAbrirReordenarLista={
                          !esModoResumen && ejerciciosState.length > 1
                            ? () => {
                                setFocusTeclado(null);
                                setReordenarVisible(true);
                              }
                            : undefined
                        }
                        onDragStart={() => setFocusTeclado(null)}
                        onDragStateChange={setCarruselArrastrando}
                        deshabilitado={esModoResumen}
                        onAddEjercicio={
                          !esModoResumen
                            ? () =>
                                setSheetActivo({
                                  tipo: 'alcance_agregar',
                                  modo: 'solo_hoy',
                                  posicion: 'despues',
                                })
                            : undefined
                        }
                      />

                      {Boolean(ejActivo) && (
                        <Animated.View
                          key={ejActivo.id || `${ejActivo.nombre}-${indexValido}`}
                          entering={
                            direccionCambio >= 0
                              ? FadeInRight.duration(180)
                              : FadeInLeft.duration(180)
                          }
                          style={{ gap: 12 }}
                        >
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
                            nombrePlan={nombrePlanVisible || 'Sesión de hoy'}
                            indiceEjercicio={indexValido}
                            totalEjercicios={ejerciciosState.length}
                            compacto={preferenciasUI.modoCompactoHero}
                            onToggleCompacto={toggleCompactoHero}
                            superserieEtiqueta={etiquetasSuperserie[indexValido]}
                            onSwipeEjercicio={manejarSwipeEjercicio}
                            onVerPrevia={() => abrirPrevia(indexValido)}
                            onReemplazar={() => abrirReemplazo(indexValido)}
                            onOpciones={() =>
                              setSheetActivo({ tipo: 'ejercicio_menu', ejIdx: indexValido })
                            }
                          />

                          <TablaSeriesFocus
                            ejIdx={indexValido}
                            series={seriesFocus}
                            esUnilateral={ejActivo.esUnilateral}
                            esCardio={esCardioActivo}
                            cargandoPrevia={cargandoHistorial}
                            modoTiempo={modoTiempoActivo}
                            modoMetricaCardio={modoMetricaActivo}
                            onCambiarModoTiempo={(modoTiempo) =>
                              cambiarModoCardio({ modoTiempo })
                            }
                            onCambiarModoMetricaCardio={(modoMetricaCardio) =>
                              cambiarModoCardio({ modoMetricaCardio })
                            }
                            nombreEjercicio={ejActivo.nombre}
                            focusCampoActivo={
                              focusTeclado && focusTeclado.ejIdx === indexValido
                                ? {
                                    sIdx: focusTeclado.sIdx,
                                    campo:
                                      focusTeclado.campo === 'peso'
                                        ? 'kg'
                                        : (focusTeclado.campo as any),
                                    dropIdx: focusTeclado.dropIdx,
                                  }
                                : null
                            }
                            onFocusCampo={(sIdx, campo, dropIdx) => {
                              Keyboard.dismiss();
                              cancelarAutoAvance();
                              setFocusTeclado({
                                ejIdx: indexValido,
                                sIdx,
                                campo: (campo === 'kg' ? 'peso' : campo) as any,
                                dropIdx,
                              });
                            }}
                            registrarNodoFoco={registrarNodoFoco}
                            onToggleCompletado={(sIdx) =>
                              toggleCompletarSerie(indexValido, sIdx)
                            }
                            onAnadirSerie={() => agregarSerieAEjercicio(indexValido)}
                            onEliminarSerie={(sIdx) =>
                              eliminarSerieConDeshacer(indexValido, sIdx)
                            }
                            modoKg={modoKgActivo}
                            modoReps={modoRepsActivo}
                            resumenEquipo={resumenEquipoActivo}
                            onConfigurarCarga={() =>
                              setConfiguracionCargaModal({ ejIdx: indexValido })
                            }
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
                                        const rp = patch.repsParciales ?? 0;
                                        actualizado.tieneParciales = rp > 0;
                                        actualizado.repsParciales = rp;
                                      }
                                      if (patch.tipo !== undefined)
                                        actualizado.tipo = patch.tipo;
                                      if (patch.estado !== undefined)
                                        actualizado.estado = patch.estado;
                                      if ('esRestPause' in patch)
                                        actualizado.esRestPause = Boolean(patch.esRestPause);
                                      if ('repsMin' in patch)
                                        actualizado.repsMin = patch.repsMin;
                                      if ('repsMax' in patch)
                                        actualizado.repsMax = patch.repsMax;
                                      if (patch.completado !== undefined)
                                        actualizado.completado = patch.completado;
                                      if (patch.rir !== undefined)
                                        actualizado.rir = patch.rir;
                                      for (const campo of [
                                        'tiempoCardio',
                                        'velocidad',
                                        'distancia',
                                        'ritmo',
                                        'nivelCardio',
                                        'intensidad',
                                      ] as const) {
                                        if (patch[campo] !== undefined) {
                                          actualizado[campo] = patch[campo];
                                        }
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

                          <TarjetaNotaEjercicio
                            nombreEjercicioLimpio={
                              parsearEjercicioInfo({ nombre: ejActivo.nombre }).nombreLimpio
                            }
                            notaFija={preferenciaActiva.notaFija || ''}
                            notaEjercicio={ejActivo.notaEjercicio || ''}
                            soloLectura={esModoResumen}
                            onFocusInput={() => setFocusTeclado(null)}
                            onChangeNotaEjercicio={(texto) =>
                              cambiarNotaEjercicioActivo(indexValido, texto)
                            }
                            onAlternarSensacion={(etiqueta) =>
                              alternarSensacionEjercicio(indexValido, etiqueta)
                            }
                            onGuardarNotaFija={(texto) => {
                              guardarPreferenciaParcialEjercicio(ejActivo, {
                                notaFija: texto || undefined,
                              });
                              mostrarSnackbar(
                                texto
                                  ? 'Recordatorio técnico fijado para futuras sesiones.'
                                  : 'Recordatorio técnico eliminado.'
                              );
                            }}
                          />
                        </Animated.View>
                      )}
                    </ScrollView>

                    {/* Dock inferior con barra de descanso flotante integrada */}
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
                        <BarraDescansoFlotante
                          estado={estadoDescanso}
                          onAjustar={(delta) =>
                            setEstadoDescanso((prev) =>
                              prev ? ajustarEstadoDescanso(prev, delta) : null
                            )
                          }
                          onSaltar={() => setEstadoDescanso(null)}
                          onFinalizar={() => setEstadoDescanso(null)}
                          onCambiarDuracionFavorita={(seg) => {
                            if (ejActivo) {
                              guardarPreferenciaParcialEjercicio(ejActivo, {
                                descansoSegundos: seg,
                              });
                            }
                            if (seg === 0) setEstadoDescanso(null);
                            else if (ejActivo) {
                              setEstadoDescanso(crearEstadoDescanso(seg, ejActivo.nombre));
                            }
                          }}
                        />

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
                              color={indiceSerieDock !== null ? noir.mint : noir.info}
                            />
                          }
                          onPress={() => {
                            if (indiceSerieDock !== null) {
                              toggleCompletarSerie(indexValido, indiceSerieDock);
                            } else if (siguienteEjercicioIdx !== null) {
                              seleccionarEjercicioActivo(siguienteEjercicioIdx);
                            } else {
                              void abrirResumenConfirmacion();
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

                    {/* Teclado inteligente animado */}
                    {focusTeclado && (
                      <TecladoEntrenamientoInteligente
                        key={`${focusTeclado.ejIdx}-${focusTeclado.sIdx}-${focusTeclado.campo}-${focusTeclado.dropIdx ?? 'base'}-${modoRepsActivo}`}
                        visible={Boolean(focusTeclado)}
                        modo={focusTeclado.campo}
                        esCardio={detectarCardio(
                          ejerciciosState[focusTeclado.ejIdx]?.nombre || '',
                          ejerciciosState[focusTeclado.ejIdx]?.esCardio
                        )}
                        modoTiempo={
                          ejerciciosState[focusTeclado.ejIdx]?.modoTiempo || 'min'
                        }
                        modoMetricaCardio={
                          ejerciciosState[focusTeclado.ejIdx]?.modoMetricaCardio ||
                          'velocidad'
                        }
                        valorActual={obtenerValorActualTeclado()}
                        nombreEjercicio={
                          parsearEjercicioInfo({
                            nombre: ejerciciosState[focusTeclado.ejIdx]?.nombre || '',
                          }).nombreLimpio
                        }
                        serieNumero={focusTeclado.sIdx + 1}
                        esUnilateral={Boolean(
                          ejerciciosState[focusTeclado.ejIdx]?.esUnilateral
                        )}
                        lado={
                          focusTeclado.campo === 'peso' || focusTeclado.campo === 'reps'
                            ? 'D'
                            : focusTeclado.campo === 'pesoI' ||
                              focusTeclado.campo === 'repsI'
                            ? 'I'
                            : undefined
                        }
                        pesoPara1RM={
                          focusTeclado.campo === 'pesoI'
                            ? ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.pesoI ||
                              ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.peso
                            : ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.peso
                        }
                        repsPara1RM={
                          focusTeclado.campo === 'repsI'
                            ? ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.repsI ||
                              ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.reps
                            : ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.reps
                        }
                        repsMin={
                          ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]
                            ?.repsMin
                        }
                        repsMax={
                          ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]
                            ?.repsMax
                        }
                        modoReps={modoRepsActivo}
                        onChangeRango={actualizarRangoDesdeTeclado}
                        estadoSerie={
                          ejerciciosState[focusTeclado.ejIdx]?.series[focusTeclado.sIdx]
                            ?.estado || 'normal'
                        }
                        valorPrevioSugerido={obtenerValorPrevioSugerido()}
                        carga={
                          focusTeclado.campo === 'pesoI'
                            ? ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.cargaI
                            : ejerciciosState[focusTeclado.ejIdx]?.series[
                                focusTeclado.sIdx
                              ]?.carga
                        }
                        tipoCarga={resolverModoCargaEjercicio(
                          ejerciciosState[focusTeclado.ejIdx] || ejActivo
                        )}
                        preferenciaCarga={
                          preferenciasCarga[
                            normalizarNombreParaPreferencia(
                              ejerciciosState[focusTeclado.ejIdx]?.nombre || ''
                            )
                          ] || PREFERENCIA_CARGA_POR_DEFECTO
                        }
                        incrementoFavorito={
                          (
                            preferenciasCarga[
                              normalizarNombreParaPreferencia(
                                ejerciciosState[focusTeclado.ejIdx]?.nombre || ''
                              )
                            ] || PREFERENCIA_CARGA_POR_DEFECTO
                          ).incrementoPeso || 2.5
                        }
                        onCambiarIncrementoFavorito={(inc) => {
                          const target = ejerciciosState[focusTeclado.ejIdx];
                          if (target) {
                            guardarPreferenciaParcialEjercicio(target, {
                              incrementoPeso: inc,
                            });
                          }
                        }}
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

        {resumenVisible && (
          <ResumenEntrenamientoModal
            visible={resumenVisible}
            nombreRutina={nombreRutinaVisible}
            fechaTexto={diaTexto}
            segundosTranscurridos={segundosResumen}
            totalSeriesEnSesion={totalSeriesEnSesion}
            totalSeriesCompletadas={totalSeriesCompletadas}
            totalSeriesNoHechas={totalSeriesNoHechas}
            volumenTotalKg={metricasResumen.volumenTotalKg}
            ejerciciosResumen={metricasResumen.ejerciciosResumen}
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

        <SheetsEntrenamiento
          sheetActivo={sheetActivo}
          ejerciciosState={ejerciciosState}
          indexValido={indexValido}
          modoCompactoHero={preferenciasUI.modoCompactoHero}
          detectarCardio={detectarCardio}
          obtenerPreferenciaEjercicio={obtenerPreferenciaEjercicio}
          resumenHerenciaPermanente={resumenHerenciaPermanente}
          onCerrar={() => setSheetActivo(null)}
          onActualizarSheet={setSheetActivo}
          onAbrirSelectorAgregar={(modo, posicion) =>
            setSelectorIntercambio({ ejIdx: indexValido, modo, accion: 'agregar', posicion })
          }
          onToggleRepsParciales={toggleRepsParciales}
          onFocusParciales={(ejIdx, sIdx) =>
            setFocusTeclado({ ejIdx, sIdx, campo: 'parciales' })
          }
          onToggleDropset={toggleDropset}
          onDuplicarSerie={duplicarSerie}
          onEliminarSerie={eliminarSerieConDeshacer}
          onEstablecerUnilateral={establecerUnilateralEjercicio}
          onAbrirConfigPlacas={(ejIdx) =>
            setConfiguracionCargaModal({ ejIdx, tipo: 'placas' })
          }
          onAbrirPrevia={abrirPrevia}
          onAbrirReemplazo={abrirReemplazo}
          onElegirModoReemplazo={elegirModoReemplazo}
          onEliminarEjercicio={eliminarEjercicioDeSesion}
          onToggleSuperserieConSiguiente={toggleSuperserieConSiguiente}
          onCambiarDescansoEjercicio={(ejIdx, seg) => {
            const ej = ejerciciosState[ejIdx];
            if (ej) guardarPreferenciaParcialEjercicio(ej, { descansoSegundos: seg });
          }}
          onToggleCompactoHero={toggleCompactoHero}
          onAbrirReordenarLista={
            !esModoResumen && ejerciciosState.length > 1
              ? () => {
                  setFocusTeclado(null);
                  setReordenarVisible(true);
                }
              : undefined
          }
          onConfirmarPermanente={consolidarCambioPermanente}
          onConfirmarEliminar={(data) => quitarEjercicioYGuardar(data.ejIdx)}
          onConfirmarDuplicado={(data) => {
            void agregarEjercicioASesion(data.nombre, data.modo, data.posicion, true);
          }}
        />

        <ReordenarEjerciciosSheet
          visible={reordenarVisible}
          ejercicios={ejerciciosState}
          etiquetasSuperserie={etiquetasSuperserie}
          tieneRutina={Boolean(registro.rutina_id)}
          onClose={() => setReordenarVisible(false)}
          onAplicarOrden={aplicarOrdenLista}
        />

        {selectorIntercambio && (
          <SelectorBibliotecaModal
            visible
            incrustado
            atrasRef={selectorAtrasRef}
            onClose={cerrarSelectorIntercambio}
            titulo={
              selectorIntercambio.accion === 'agregar'
                ? 'Añadir ejercicio'
                : 'Reemplazar ejercicio'
            }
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
                void agregarEjercicioASesion(
                  seleccionado.nombre,
                  pendiente.modo,
                  pendiente.posicion ?? ejerciciosState.length
                );
              } else {
                void aplicarIntercambioEjercicio(
                  pendiente.ejIdx,
                  seleccionado.nombre,
                  pendiente.modo
                );
              }
            }}
          />
        )}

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
              const normalizada = guardarPreferenciaParcialEjercicio(actual, {
                ...normalizarPreferenciaCarga(preferencia),
                tipo: tipoConfig,
              });
              const cambioAPlacas =
                tipoConfig === 'placas' &&
                resolverModoCargaEjercicio(actual) !== 'placas';
              setEjerciciosState((prev) => {
                const next = prev.map((item, i) => {
                  if (i !== idx) return item;
                  return {
                    ...item,
                    modoKg: tipoConfig,
                    series: item.series.map((serie) => {
                      const principal = cambioAPlacas
                        ? convertirCargaAModo(
                            serie.carga,
                            'placas',
                            serie.peso,
                            normalizada
                          )
                        : recalcularPesoDeCarga(serie.carga, normalizada, serie.peso);
                      if (!item.esUnilateral) {
                        return {
                          ...serie,
                          carga: principal.carga,
                          peso: principal.peso,
                        };
                      }
                      const pesoIRef =
                        serie.pesoI !== undefined && serie.pesoI !== ''
                          ? serie.pesoI
                          : serie.peso;
                      const izquierdo = cambioAPlacas
                        ? convertirCargaAModo(
                            serie.cargaI,
                            'placas',
                            pesoIRef,
                            normalizada
                          )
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
                guardarDraftAuto(next, notasSesion, idx, true);
                return next;
              });
              setConfiguracionCargaModal(null);
              mostrarSnackbar('Ajustes de carga guardados.');
            }}
          />
        )}

        {previaEjercicio && (
          <HistorialEjercicioModal
            visible
            nombreEjercicio={previaEjercicio.nombre}
            esCardio={detectarCardio(
              previaEjercicio.nombre,
              ejerciciosState[previaEjercicio.ejIdx]?.esCardio
            )}
            registroActualId={registro?.id}
            onClose={() => setPreviaEjercicio(null)}
            onUsarSesion={(sesion) => {
              aplicarSeriesHistorial(previaEjercicio.ejIdx, sesion);
            }}
          />
        )}

        {snackbar && (
          <View
            style={[
              styles.snackbarContainer,
              {
                bottom: barBottomPadding + (isLandscape ? 60 : 76),
                left: isLandscape || isTablet ? 'auto' : gutter,
                right: isLandscape || isTablet ? 'auto' : gutter,
                width:
                  isLandscape || isTablet
                    ? Math.min(width - gutter * 2, 600)
                    : undefined,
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
                <Text style={styles.snackbarBtnText}>
                  {snackbar.textoAccion || 'DESHACER (6s)'}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}
