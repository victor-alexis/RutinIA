import type { CargaSerie, DiscoPorLado, TipoCarga } from '../tipos';
import { calcularDiscosPorLado, calcularPesoTotalConDiscos } from './calculadoraFuerza';
import { leerLocal, escribirLocal } from './almacenamientoLocal';

export interface PreferenciaCargaEjercicio {
  tipo: TipoCarga;
  pesoBarra: number;
  pesoBase: number;
  kgPorPlaca: number | null;
  discosDisponibles: number[];
  esUnilateral?: boolean;
  modoReps?: 'reps' | 'rango';
  incrementoPeso?: number;
  descansoSegundos?: number;
  notaFija?: string;
}

export type PreferenciasCargaPorEjercicio = Record<string, PreferenciaCargaEjercicio>;

export const DISCOS_DISPONIBLES_POR_DEFECTO = [25, 20, 15, 10, 5, 2.5, 1.25];
const SUFIJO_PREFERENCIAS_CARGA = 'preferencias_carga_ejercicio_v1';

export const PREFERENCIA_CARGA_POR_DEFECTO: PreferenciaCargaEjercicio = {
  tipo: 'kg',
  pesoBarra: 20,
  pesoBase: 0,
  kgPorPlaca: null,
  discosDisponibles: DISCOS_DISPONIBLES_POR_DEFECTO,
};

export function normalizarNombreParaPreferencia(nombre: string): string {
  return (nombre || '')
    .replace(/^\[U(NILATERAL)?\]\s*/i, '')
    .replace(/^\(U(NILATERAL)?\)\s*/i, '')
    .replace(/^\[D\/I\]\s*/i, '')
    .replace(/^\(D\/I\)\s*/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function esTipoCarga(valor: unknown): valor is TipoCarga {
  return valor === 'kg' || valor === 'placas' || valor === 'discos_barra' || valor === 'discos_maquina';
}

export function normalizarPreferenciaCarga(
  preferencia?: Partial<PreferenciaCargaEjercicio> | null
): PreferenciaCargaEjercicio {
  const disponibles = Array.isArray(preferencia?.discosDisponibles)
    ? preferencia.discosDisponibles
        .map(Number)
        .filter((peso) => Number.isFinite(peso) && peso > 0)
    : DISCOS_DISPONIBLES_POR_DEFECTO;
  const kgPorPlaca = Number(preferencia?.kgPorPlaca);
  const incrementoRaw = Number(preferencia?.incrementoPeso);
  const incrementoPeso =
    incrementoRaw === 1.25 || incrementoRaw === 2.5 || incrementoRaw === 5
      ? incrementoRaw
      : undefined;
  const descansoRaw = preferencia?.descansoSegundos;
  const descansoSegundos =
    descansoRaw !== undefined && Number.isFinite(Number(descansoRaw)) && Number(descansoRaw) >= 0
      ? Math.round(Number(descansoRaw))
      : undefined;
  const modoReps =
    preferencia?.modoReps === 'reps' || preferencia?.modoReps === 'rango'
      ? preferencia.modoReps
      : undefined;
  const notaFija =
    typeof preferencia?.notaFija === 'string' && preferencia.notaFija.trim().length > 0
      ? preferencia.notaFija.trim()
      : undefined;

  return {
    tipo: esTipoCarga(preferencia?.tipo) ? preferencia.tipo : 'kg',
    pesoBarra: Number.isFinite(Number(preferencia?.pesoBarra)) && Number(preferencia?.pesoBarra) >= 0
      ? Number(preferencia?.pesoBarra)
      : 20,
    pesoBase: Number.isFinite(Number(preferencia?.pesoBase)) && Number(preferencia?.pesoBase) >= 0
      ? Number(preferencia?.pesoBase)
      : 0,
    kgPorPlaca: Number.isFinite(kgPorPlaca) && kgPorPlaca > 0 ? kgPorPlaca : null,
    discosDisponibles: [...new Set(disponibles)].sort((a, b) => b - a),
    ...(typeof preferencia?.esUnilateral === 'boolean'
      ? { esUnilateral: preferencia.esUnilateral }
      : {}),
    ...(modoReps ? { modoReps } : {}),
    ...(incrementoPeso ? { incrementoPeso } : {}),
    ...(descansoSegundos !== undefined ? { descansoSegundos } : {}),
    ...(notaFija ? { notaFija } : {}),
  };
}

export async function leerPreferenciasCarga(): Promise<PreferenciasCargaPorEjercicio> {
  const raw = await leerLocal(SUFIJO_PREFERENCIAS_CARGA);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).map(([nombre, valor]) => [
        nombre,
        normalizarPreferenciaCarga(valor as Partial<PreferenciaCargaEjercicio>),
      ])
    );
  } catch {
    return {};
  }
}

export async function guardarPreferenciaCarga(
  nombreEjercicio: string,
  preferencia: PreferenciaCargaEjercicio
): Promise<void> {
  const claveNombre = normalizarNombreParaPreferencia(nombreEjercicio);
  if (!claveNombre) return;
  const preferencias = await leerPreferenciasCarga();
  preferencias[claveNombre] = normalizarPreferenciaCarga(preferencia);
  await escribirLocal(SUFIJO_PREFERENCIAS_CARGA, JSON.stringify(preferencias));
}

export function calcularKgDesdeCarga(
  carga: CargaSerie,
  preferencia: PreferenciaCargaEjercicio
): number | null {
  if (carga.tipo === 'kg') return null;
  if (carga.tipo === 'placas') {
    if (!preferencia.kgPorPlaca || !Number.isFinite(carga.placas)) return null;
    return Math.round((Math.max(0, carga.placas || 0) * preferencia.kgPorPlaca) * 100) / 100;
  }
  const pesoBase =
    carga.pesoBase ?? (carga.tipo === 'discos_barra' ? preferencia.pesoBarra : preferencia.pesoBase);
  return calcularPesoTotalConDiscos(carga.discosPorLado || [], pesoBase);
}

/**
 * Infiere la unidad de carga de un ejercicio a partir de sus series.
 * Es la fuente de verdad para sesiones antiguas que no guardaron `modoKg`.
 */
export function inferirTipoCargaDesdeSeries(
  series: { carga?: CargaSerie; cargaI?: CargaSerie }[]
): TipoCarga {
  const conteo = new Map<TipoCarga, number>();
  for (const serie of series) {
    for (const carga of [serie.carga, serie.cargaI]) {
      if (!carga?.tipo) continue;
      conteo.set(carga.tipo, (conteo.get(carga.tipo) || 0) + 1);
    }
  }
  const noKg = [...conteo.entries()].filter(([tipo]) => tipo !== 'kg');
  if (noKg.length === 0) return 'kg';
  return noKg.sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Convierte la carga de una serie al modo elegido sin perder el valor en kg
 * cuando existe una equivalencia. Las repeticiones, RIR y estados no se tocan.
 */
export function convertirCargaAModo(
  cargaActual: CargaSerie | undefined,
  tipoDestino: TipoCarga,
  pesoActual: string,
  preferencia: PreferenciaCargaEjercicio
): { carga?: CargaSerie; peso: string } {
  const pesoNumero = Number(pesoActual.replace(',', '.')) || 0;
  const calculadoActual = cargaActual ? calcularKgDesdeCarga(cargaActual, preferencia) : null;
  const kgActual = pesoNumero > 0 ? pesoNumero : calculadoActual && calculadoActual > 0 ? calculadoActual : 0;

  if (tipoDestino === 'kg') {
    return { carga: undefined, peso: kgActual > 0 ? String(kgActual) : '' };
  }

  if (tipoDestino === 'placas') {
    const placasPrevias =
      cargaActual?.tipo === 'placas' ? Math.max(0, Math.floor(cargaActual.placas || 0)) : 0;
    let placas = placasPrevias;
    if (placas === 0 && preferencia.kgPorPlaca && kgActual > 0) {
      placas = Math.max(0, Math.round(kgActual / preferencia.kgPorPlaca));
    }
    const kgPlacas = preferencia.kgPorPlaca
      ? Math.round(placas * preferencia.kgPorPlaca * 100) / 100
      : 0;
    return {
      carga: { tipo: 'placas', placas },
      peso: kgPlacas > 0 ? String(kgPlacas) : '',
    };
  }

  const base = tipoDestino === 'discos_barra' ? preferencia.pesoBarra : preferencia.pesoBase;
  let discos: DiscoPorLado[] =
    cargaActual?.tipo === tipoDestino
      ? (cargaActual.discosPorLado || []).map((item) => ({ ...item }))
      : [];

  // Si venimos de kg/placas, proponemos la combinación de discos más cercana.
  if (discos.length === 0 && kgActual > base && preferencia.discosDisponibles.length > 0) {
    const distribucion = calcularDiscosPorLado(kgActual, base, preferencia.discosDisponibles);
    discos = distribucion.discos.map((item) => ({ ...item }));
  }

  const carga: CargaSerie = { tipo: tipoDestino, pesoBase: base, discosPorLado: discos };
  if (kgActual <= 0) return { carga, peso: '' };
  const kgDiscos = calcularKgDesdeCarga(carga, preferencia);
  return { carga, peso: kgDiscos != null ? String(kgDiscos) : '' };
}

/**
 * Recalcula el total en kg de una carga ya registrada tras cambiar la
 * configuración del equipo (barra, base, kg por placa...).
 */
export function recalcularPesoDeCarga(
  carga: CargaSerie | undefined,
  preferencia: PreferenciaCargaEjercicio,
  pesoActual = ''
): { carga?: CargaSerie; peso: string } {
  if (!carga || carga.tipo === 'kg') return { carga: undefined, peso: pesoActual };
  const actualizada: CargaSerie = {
    ...carga,
    pesoBase:
      carga.tipo === 'discos_barra'
        ? preferencia.pesoBarra
        : carga.tipo === 'discos_maquina'
        ? preferencia.pesoBase
        : carga.pesoBase,
  };
  const kg = calcularKgDesdeCarga(actualizada, preferencia);
  return { carga: actualizada, peso: kg != null && kg > 0 ? String(kg) : '' };
}

export function formatearPreviaSerie(serie: {
  peso: string;
  reps: string;
  pesoI?: string;
  repsI?: string;
  carga?: CargaSerie;
  cargaI?: CargaSerie;
  esUnilateral?: boolean;
  esCardio?: boolean;
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
}): string | undefined {
  if (
    serie.esCardio ||
    serie.tiempoCardio ||
    serie.velocidad ||
    serie.distancia ||
    serie.ritmo ||
    serie.nivelCardio ||
    serie.intensidad
  ) {
    const partes: string[] = [];
    if (serie.tiempoCardio) {
      partes.push(serie.tiempoCardio.includes(':') ? serie.tiempoCardio : `${serie.tiempoCardio}m`);
    }
    if (serie.velocidad) {
      partes.push(`${serie.velocidad} km/h`);
    } else if (serie.distancia) {
      partes.push(`${serie.distancia} km`);
    } else if (serie.nivelCardio) {
      partes.push(`Nv ${serie.nivelCardio}`);
    } else if (serie.ritmo) {
      partes.push(`${serie.ritmo}/km`);
    }
    if (serie.intensidad) {
      partes.push(serie.intensidad.toUpperCase().startsWith('Z') ? serie.intensidad.toUpperCase() : `RPE ${serie.intensidad}`);
    }
    return partes.length > 0 ? partes.join(' · ') : undefined;
  }

  const placasD =
    serie.carga?.tipo === 'placas' ? Math.max(0, Math.floor(serie.carga.placas || 0)) : 0;
  const placasI =
    serie.cargaI?.tipo === 'placas' ? Math.max(0, Math.floor(serie.cargaI.placas || 0)) : 0;
  const tienePlacas = placasD > 0;
  const tienePlacasI = placasI > 0;
  if (!serie.peso && !serie.pesoI && !serie.reps && !serie.repsI && !tienePlacas && !tienePlacasI) {
    return undefined;
  }

  const usaUnilateral = Boolean(
    serie.esUnilateral ||
      (serie.pesoI && serie.pesoI !== serie.peso) ||
      (serie.repsI && serie.repsI !== serie.reps) ||
      (tienePlacasI && placasI !== placasD)
  );

  if (usaUnilateral) {
    const usaPl = serie.carga?.tipo === 'placas' || tienePlacas || tienePlacasI;
    const cargaD = usaPl
      ? placasD > 0
        ? `${placasD}pl`
        : serie.peso
        ? `${serie.peso}k`
        : ''
      : serie.peso
      ? `${serie.peso}k`
      : '';
    const cargaI = usaPl
      ? (placasI || placasD) > 0
        ? `${placasI || placasD}pl`
        : (serie.pesoI || serie.peso)
        ? `${serie.pesoI || serie.peso}k`
        : ''
      : (serie.pesoI || serie.peso)
      ? `${serie.pesoI || serie.peso}k`
      : '';
    const repsD = serie.reps || serie.repsI || '';
    const repsI = serie.repsI || serie.reps || '';
    const ladoD = [cargaD, repsD ? `×${repsD}` : ''].filter(Boolean).join('');
    const ladoI = [cargaI, repsI ? `×${repsI}` : ''].filter(Boolean).join('');
    if (ladoD && ladoI && ladoD !== ladoI) {
      return `D ${ladoD}\nI ${ladoI}`;
    }
    if (ladoD || ladoI) {
      return `${ladoD || ladoI} D/I`;
    }
  }

  const reps = serie.reps || serie.repsI || '—';
  if (serie.carga?.tipo === 'placas' || tienePlacas || tienePlacasI) {
    const placas = Math.max(placasD, placasI);
    if (placas > 0) return `${placas} pl × ${reps}`;
    if (serie.peso || serie.pesoI) return `${serie.peso || serie.pesoI} kg × ${reps}`;
    return reps !== '—' ? `${reps} reps` : undefined;
  }
  const pesoVisible = serie.peso || serie.pesoI;
  if (pesoVisible) return `${pesoVisible} kg × ${reps}`;
  return reps !== '—' ? `${reps} reps` : undefined;
}

export function crearCargaDesdeValor(
  tipo: TipoCarga,
  valor: string,
  preferencia: PreferenciaCargaEjercicio,
  anterior?: CargaSerie
): CargaSerie {
  const numero = Number(valor.replace(',', '.'));
  if (tipo === 'placas') {
    return { tipo, placas: Number.isFinite(numero) ? Math.max(0, Math.floor(numero)) : 0 };
  }
  if (tipo === 'discos_barra' || tipo === 'discos_maquina') {
    return {
      tipo,
      pesoBase: tipo === 'discos_barra' ? preferencia.pesoBarra : preferencia.pesoBase,
      discosPorLado: anterior?.tipo === tipo ? anterior.discosPorLado || [] : [],
    };
  }
  return { tipo: 'kg' };
}

export function formatearComposicionDiscos(discos: readonly DiscoPorLado[] = []): string {
  const piezas = discos
    .filter((item) => item.cantidadPorLado > 0 && item.disco > 0)
    .slice()
    .sort((a, b) => b.disco - a.disco)
    .map((item) => (item.cantidadPorLado > 1 ? `${item.cantidadPorLado}×${item.disco}` : `${item.disco}`));
  return piezas.length > 0 ? `${piezas.join('+')} /lado` : 'Sin discos';
}

export function formatearDetalleCarga(carga?: CargaSerie | null): string {
  if (!carga) return '';
  if (carga.tipo === 'placas') {
    const cantidad = Math.max(0, Math.floor(carga.placas || 0));
    return `${cantidad} ${cantidad === 1 ? 'placa' : 'placas'}`;
  }
  if (carga.tipo === 'discos_barra' || carga.tipo === 'discos_maquina') {
    return formatearComposicionDiscos(carga.discosPorLado);
  }
  return '';
}

export function formatearCargaVisible(
  carga: CargaSerie | undefined,
  pesoKg?: number | null,
  preferencia?: PreferenciaCargaEjercicio
): { principal: string; unidad: string; detalle: string } {
  const detalle = formatearDetalleCarga(carga);
  if (pesoKg !== null && pesoKg !== undefined && Number.isFinite(pesoKg) && pesoKg > 0) {
    return { principal: `${pesoKg}`, unidad: 'kg', detalle };
  }
  if (carga?.tipo === 'placas') {
    const placas = Math.max(0, Math.floor(carga.placas || 0));
    return {
      principal: `${placas}`,
      unidad: 'placas',
      detalle,
    };
  }
  return { principal: '—', unidad: '', detalle };
}

