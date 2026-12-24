import type { PreferenciaCargaEjercicio } from './cargasEjercicio';

export type EstadoDescanso = {
  activo: boolean;
  inicioTimestamp: number;
  finTimestamp: number;
  duracionTotalSeg: number;
  nombreEjercicio: string;
  etiquetaSiguiente?: string;
  completado?: boolean;
};

const REGEX_EJERCICIO_COMPUESTO =
  /sentadilla|squat|peso muerto|deadlift|press banca|bench|dominada|pull.?up|remo con barra|press militar|hip thrust/i;

export function crearEstadoDescanso(
  duracionSeg: number,
  nombreEjercicio: string,
  etiquetaSiguiente?: string
): EstadoDescanso {
  const ahora = Date.now();
  const duracion = Math.max(10, Math.round(duracionSeg));
  return {
    activo: true,
    inicioTimestamp: ahora,
    finTimestamp: ahora + duracion * 1000,
    duracionTotalSeg: duracion,
    nombreEjercicio,
    etiquetaSiguiente,
    completado: false,
  };
}

export function ajustarEstadoDescanso(
  estado: EstadoDescanso,
  deltaSeg: number
): EstadoDescanso {
  const ahora = Date.now();
  const restanteActual = Math.max(0, Math.ceil((estado.finTimestamp - ahora) / 1000));
  const nuevoRestante = Math.max(0, restanteActual + deltaSeg);
  const nuevaDuracion = Math.max(nuevoRestante, estado.duracionTotalSeg + deltaSeg, 10);
  return {
    ...estado,
    activo: nuevoRestante > 0,
    finTimestamp: ahora + nuevoRestante * 1000,
    duracionTotalSeg: nuevaDuracion,
    completado: nuevoRestante <= 0,
  };
}

export function calcularSegundosRestantesDescanso(
  estado: EstadoDescanso,
  ahora = Date.now()
): number {
  if (!estado.activo) return 0;
  return Math.max(0, Math.ceil((estado.finTimestamp - ahora) / 1000));
}

export function inferirDescansoSugerido({
  nombreEjercicio,
  esCardio,
  estadoSerie,
  preferencia,
  defaultSegundos = 90,
}: {
  nombreEjercicio: string;
  esCardio?: boolean;
  estadoSerie?: 'normal' | 'fallo' | 'no_hecha';
  preferencia?: Partial<PreferenciaCargaEjercicio> | null;
  defaultSegundos?: number;
}): number {
  if (preferencia?.descansoSegundos !== undefined) {
    return Math.max(0, Math.round(preferencia.descansoSegundos));
  }
  if (estadoSerie === 'fallo') return 150;
  if (esCardio) return 45;
  if (REGEX_EJERCICIO_COMPUESTO.test(nombreEjercicio || '')) return 120;
  return defaultSegundos > 0 ? Math.round(defaultSegundos) : 90;
}
