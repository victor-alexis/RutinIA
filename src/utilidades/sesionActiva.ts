import {
  alternarPausaTimer,
  calcularSegundosTranscurridos,
  EstadoTimer,
  limpiarTimerSesion,
  obtenerOIniciarTimer,
} from './temporizador';
import { eliminarLocal, escribirLocal, leerLocal } from './almacenamientoLocal';
import type { CargaSerie, ModoMetricaCardio, ModoTiempoCardio, TipoSerieRegistro } from '../tipos';

type DropDraftItem = {
  orden: number;
  kg: string;
  reps: string;
  rir?: string;
};

export type SerieEjecucionDraft = {
  id: string;
  peso: string;
  reps: string;
  pesoI?: string;
  repsI?: string;
  carga?: CargaSerie;
  cargaI?: CargaSerie;
  rir: string;
  nota: string;
  completado: boolean;
  repsParciales?: number;
  tieneParciales?: boolean;
  esDropset?: boolean;
  esRestPause?: boolean;
  drops?: DropDraftItem[];
  tipo?: TipoSerieRegistro;
  estado?: 'normal' | 'fallo' | 'no_hecha';
  repsMin?: number;
  repsMax?: number;
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
};

export type EjercicioStateDraft = {
  id: string;
  nombre: string;
  esUnilateral: boolean;
  esCardio?: boolean;
  series: SerieEjecucionDraft[];
  sustituye_a_nombre?: string | null;
  sustituye_a_ejercicio_id?: string | null;
  sustitucion_alcance?: 'solo_hoy' | 'rutina' | null;
  notaEjercicio?: string;
  origenSesion?: 'rutina' | 'solo_hoy';
  ordenSesion?: number;
  modoKg?: CargaSerie['tipo'];
  modoReps?: 'reps' | 'rango';
  modoTiempo?: ModoTiempoCardio;
  modoMetricaCardio?: ModoMetricaCardio;
  superserieGrupoId?: string | null;
};

export type BorradorSesion = {
  registroId: string;
  nombreRutina: string;
  fechaISO: string;
  notasSesion: string;
  ejerciciosState: EjercicioStateDraft[];
  /** Último ejercicio que el usuario tenía seleccionado en la sesión. */
  ejercicioActivoIndex?: number;
  updatedAt: number;
};

export type SesionActivaInfo = {
  registroId: string;
  nombreRutina: string;
  fechaISO: string;
  segsTranscurridos: number;
  seriesCompletadas: number;
  totalSeries: number;
  /** Indica si el cronómetro está detenido por una pausa manual. */
  pausado: boolean;
  /** Momento en el que se calculó `segsTranscurridos` (para animar sin desfases). */
  actualizadoEn: number;
};

const BORRADOR_SUFIJO = 'sesion_borrador_';
const SESION_ACTIVA_SUFIJO = 'sesion_activa_id';
const DEBOUNCE_DISCO_MS = 400;

function getBorradorSufijo(registroId: string): string {
  return `${BORRADOR_SUFIJO}${registroId}`;
}

type SesionListener = (info: SesionActivaInfo | null) => void;
const sesionListeners = new Set<SesionListener>();

// Caché en memoria para emitir estado en 0 ms sin bloquear con I/O de AsyncStorage en cada tecla.
let borradorEnMemoria: BorradorSesion | null = null;
let sesionInfoEnMemoria: SesionActivaInfo | null = null;
let timerPendienteDisco: ReturnType<typeof setTimeout> | null = null;
let borradorPendienteDisco: BorradorSesion | null = null;

function notificarListeners(info: SesionActivaInfo | null): void {
  sesionInfoEnMemoria = info;
  for (const fn of sesionListeners) {
    try {
      fn(info);
    } catch (err) {
      console.warn('Error en listener de sesión activa:', err);
    }
  }
}

function calcularProgresoBorrador(borrador: BorradorSesion): {
  seriesCompletadas: number;
  totalSeries: number;
} {
  let seriesCompletadas = 0;
  let totalSeries = 0;
  borrador.ejerciciosState.forEach((ej) => {
    totalSeries += ej.series.filter((s) => s.estado !== 'no_hecha').length;
    seriesCompletadas += ej.series.filter((s) => s.completado && s.estado !== 'no_hecha').length;
  });
  return { seriesCompletadas, totalSeries };
}

async function escribirBorradorEnDisco(borrador: BorradorSesion): Promise<void> {
  await escribirLocal(getBorradorSufijo(borrador.registroId), JSON.stringify(borrador));
  await escribirLocal(SESION_ACTIVA_SUFIJO, borrador.registroId);
}

/**
 * Fuerza la escritura inmediata de cualquier borrador pendiente en el debounce.
 */
export async function flushBorradorSesion(): Promise<void> {
  if (timerPendienteDisco) {
    clearTimeout(timerPendienteDisco);
    timerPendienteDisco = null;
  }
  const pendiente = borradorPendienteDisco;
  borradorPendienteDisco = null;
  if (pendiente) {
    try {
      await escribirBorradorEnDisco(pendiente);
    } catch (err) {
      console.warn('Error volcando borrador de sesión:', err);
    }
  }
}

/**
 * Permite suscribirse en tiempo real a cualquier cambio en la sesión en vivo
 * (inicio, progreso de series, salida, descarte o finalización).
 */
export function subscribirSesionActiva(fn: SesionListener): () => void {
  sesionListeners.add(fn);
  return () => {
    sesionListeners.delete(fn);
  };
}

/**
 * Notifica a todas las pantallas (Home, Calendario, etc.) sobre el estado actual
 * de la sesión activa.
 */
export async function emitirCambioSesionActiva(): Promise<void> {
  try {
    const info = await obtenerSesionActivaInfo();
    notificarListeners(info);
  } catch (err) {
    console.warn('Error emitiendo cambio de sesión activa:', err);
  }
}

/**
 * Guarda el estado en vivo (series, peso, reps, notas) y marca la sesión como activa.
 * Actualiza la caché en memoria y notifica en 0 ms; la escritura en disco se agrupa
 * con un debounce de 400 ms salvo que `opciones.inmediato` sea `true`.
 */
export async function guardarBorradorSesion(
  registroId: string,
  data: {
    nombreRutina: string;
    fechaISO: string;
    notasSesion: string;
    ejerciciosState: EjercicioStateDraft[];
    ejercicioActivoIndex?: number;
  },
  opciones?: {
    inmediato?: boolean;
    estadoTimer?: EstadoTimer | null;
  }
): Promise<void> {
  try {
    const ahora = Date.now();
    const borrador: BorradorSesion = {
      registroId,
      nombreRutina: data.nombreRutina,
      fechaISO: data.fechaISO,
      notasSesion: data.notasSesion,
      ejerciciosState: data.ejerciciosState,
      ejercicioActivoIndex: Math.max(0, Math.floor(data.ejercicioActivoIndex ?? 0)),
      updatedAt: ahora,
    };

    borradorEnMemoria = borrador;
    borradorPendienteDisco = borrador;

    const { seriesCompletadas, totalSeries } = calcularProgresoBorrador(borrador);
    const estadoTimer = opciones?.estadoTimer;
    const infoPrev =
      sesionInfoEnMemoria && sesionInfoEnMemoria.registroId === registroId
        ? sesionInfoEnMemoria
        : null;
    const segsCalculados = estadoTimer
      ? calcularSegundosTranscurridos(estadoTimer)
      : infoPrev
      ? infoPrev.segsTranscurridos +
        (infoPrev.pausado ? 0 : Math.max(0, Math.floor((ahora - infoPrev.actualizadoEn) / 1000)))
      : 0;

    notificarListeners({
      registroId,
      nombreRutina: borrador.nombreRutina || 'Entrenamiento',
      fechaISO: borrador.fechaISO,
      segsTranscurridos: segsCalculados,
      seriesCompletadas,
      totalSeries,
      pausado: estadoTimer ? estadoTimer.pausado : infoPrev?.pausado ?? false,
      actualizadoEn: ahora,
    });

    if (opciones?.inmediato) {
      await flushBorradorSesion();
      return;
    }

    if (timerPendienteDisco) clearTimeout(timerPendienteDisco);
    timerPendienteDisco = setTimeout(() => {
      timerPendienteDisco = null;
      const snapshot = borradorPendienteDisco;
      borradorPendienteDisco = null;
      if (snapshot) {
        escribirBorradorEnDisco(snapshot).catch((err) => {
          console.warn('Error guardando borrador de sesión (debounce):', err);
        });
      }
    }, DEBOUNCE_DISCO_MS);
  } catch (err) {
    console.warn('Error guardando borrador de sesión:', err);
  }
}

/**
 * Obtiene el borrador guardado para un registro de entrenamiento.
 */
export async function obtenerBorradorSesion(registroId: string): Promise<BorradorSesion | null> {
  if (borradorEnMemoria && borradorEnMemoria.registroId === registroId) {
    return borradorEnMemoria;
  }
  try {
    const raw = await leerLocal(getBorradorSufijo(registroId));
    if (raw) {
      const parsed = JSON.parse(raw) as BorradorSesion;
      borradorEnMemoria = parsed;
      return parsed;
    }
  } catch (err) {
    console.warn('Error obteniendo borrador de sesión:', err);
  }
  return null;
}

/**
 * Revisa si existe una sesión activa sin finalizar al abrir/volver a la app.
 */
export async function obtenerSesionActivaInfo(): Promise<SesionActivaInfo | null> {
  try {
    const activeId =
      borradorEnMemoria?.registroId || (await leerLocal(SESION_ACTIVA_SUFIJO));
    if (!activeId) {
      sesionInfoEnMemoria = null;
      return null;
    }

    const borrador = await obtenerBorradorSesion(activeId);
    if (!borrador) {
      sesionInfoEnMemoria = null;
      return null;
    }

    const timerState = await obtenerOIniciarTimer(activeId);
    const segsTranscurridos = calcularSegundosTranscurridos(timerState);
    const { seriesCompletadas, totalSeries } = calcularProgresoBorrador(borrador);

    const info: SesionActivaInfo = {
      registroId: activeId,
      nombreRutina: borrador.nombreRutina || 'Entrenamiento',
      fechaISO: borrador.fechaISO,
      segsTranscurridos,
      seriesCompletadas,
      totalSeries,
      pausado: timerState.pausado,
      actualizadoEn: Date.now(),
    };
    sesionInfoEnMemoria = info;
    return info;
  } catch (err) {
    console.warn('Error obteniendo sesión activa:', err);
    return null;
  }
}

/**
 * Pausa o reanuda el cronómetro directamente desde el mini-panel flotante.
 */
export async function alternarPausaDesdeMiniPanel(
  registroId: string
): Promise<SesionActivaInfo | null> {
  try {
    const timerActual = await obtenerOIniciarTimer(registroId);
    const nuevoTimer = await alternarPausaTimer(timerActual);
    const borrador = await obtenerBorradorSesion(registroId);
    if (!borrador) return null;
    const { seriesCompletadas, totalSeries } = calcularProgresoBorrador(borrador);
    const info: SesionActivaInfo = {
      registroId,
      nombreRutina: borrador.nombreRutina || 'Entrenamiento',
      fechaISO: borrador.fechaISO,
      segsTranscurridos: calcularSegundosTranscurridos(nuevoTimer),
      seriesCompletadas,
      totalSeries,
      pausado: nuevoTimer.pausado,
      actualizadoEn: Date.now(),
    };
    notificarListeners(info);
    return info;
  } catch (err) {
    console.warn('Error alternando pausa desde mini-panel:', err);
    return null;
  }
}

/**
 * Marca como completada la primera serie pendiente del ejercicio activo desde el mini-panel.
 */
export async function completarSerieActualDesdeMiniPanel(
  registroId: string
): Promise<{ info: SesionActivaInfo | null; mensaje: string } | null> {
  try {
    const borrador = await obtenerBorradorSesion(registroId);
    if (!borrador || borrador.ejerciciosState.length === 0) return null;

    const ejIdxInicial = Math.min(
      Math.max(0, borrador.ejercicioActivoIndex ?? 0),
      borrador.ejerciciosState.length - 1
    );

    let objetivoEjIdx = -1;
    let objetivoSerieIdx = -1;

    // Buscar primero en el ejercicio activo; si ya está listo, saltar al siguiente pendiente.
    const ordenBusqueda = [
      ...borrador.ejerciciosState.map((_, i) => i).slice(ejIdxInicial),
      ...borrador.ejerciciosState.map((_, i) => i).slice(0, ejIdxInicial),
    ];
    for (const idx of ordenBusqueda) {
      const sIdx = borrador.ejerciciosState[idx].series.findIndex(
        (s) => !s.completado && s.estado !== 'no_hecha'
      );
      if (sIdx >= 0) {
        objetivoEjIdx = idx;
        objetivoSerieIdx = sIdx;
        break;
      }
    }

    if (objetivoEjIdx < 0 || objetivoSerieIdx < 0) {
      return {
        info: sesionInfoEnMemoria,
        mensaje: 'Todas las series ya están completadas',
      };
    }

    const siguientesEjercicios = borrador.ejerciciosState.map((ej, eIdx) => {
      if (eIdx !== objetivoEjIdx) return ej;
      return {
        ...ej,
        series: ej.series.map((s, sIdx) =>
          sIdx === objetivoSerieIdx ? { ...s, completado: true } : s
        ),
      };
    });

    const estadoTimer = await obtenerOIniciarTimer(registroId);
    await guardarBorradorSesion(
      registroId,
      {
        nombreRutina: borrador.nombreRutina,
        fechaISO: borrador.fechaISO,
        notasSesion: borrador.notasSesion,
        ejerciciosState: siguientesEjercicios,
        ejercicioActivoIndex: objetivoEjIdx,
      },
      { inmediato: true, estadoTimer }
    );

    const nombreEj = siguientesEjercicios[objetivoEjIdx]?.nombre || 'Ejercicio';
    return {
      info: sesionInfoEnMemoria,
      mensaje: `Serie ${objetivoSerieIdx + 1} de ${nombreEj} completada`,
    };
  } catch (err) {
    console.warn('Error completando serie desde mini-panel:', err);
    return null;
  }
}

/**
 * Limpia el borrador, el timer, la caché en memoria y la marca de sesión activa.
 */
export async function limpiarSesionActiva(registroId: string): Promise<void> {
  try {
    if (timerPendienteDisco) {
      clearTimeout(timerPendienteDisco);
      timerPendienteDisco = null;
    }
    if (borradorPendienteDisco?.registroId === registroId) {
      borradorPendienteDisco = null;
    }
    if (borradorEnMemoria?.registroId === registroId) {
      borradorEnMemoria = null;
    }
    await eliminarLocal(getBorradorSufijo(registroId));
    const activeId = await leerLocal(SESION_ACTIVA_SUFIJO);
    if (activeId === registroId) {
      await eliminarLocal(SESION_ACTIVA_SUFIJO);
    }
    await limpiarTimerSesion(registroId);
    notificarListeners(null);
  } catch (err) {
    console.warn('Error limpiando sesión activa:', err);
  }
}
