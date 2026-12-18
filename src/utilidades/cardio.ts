import { normalizarTexto } from './texto';

export type ModoTiempoCardio = 'min' | 'mmss';
export type ModoMetricaCardio = 'velocidad' | 'distancia' | 'ritmo' | 'nivel';

export type ZonaIntensidadCardio = {
  codigo: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
  etiqueta: string;
  etiquetaCorta: string;
  rpeEquivalente: number;
  color: string;
  descripcion: string;
};

export const ZONAS_INTENSIDAD_CARDIO: ZonaIntensidadCardio[] = [
  {
    codigo: 'Z1',
    etiqueta: 'Z1 Suave',
    etiquetaCorta: 'Z1',
    rpeEquivalente: 2,
    color: '#38BDF8',
    descripcion: 'Recuperación activa · respiración muy cómoda',
  },
  {
    codigo: 'Z2',
    etiqueta: 'Z2 Moderada',
    etiquetaCorta: 'Z2',
    rpeEquivalente: 4,
    color: '#34D399',
    descripcion: 'Base aeróbica · ritmo conversacional',
  },
  {
    codigo: 'Z3',
    etiqueta: 'Z3 Tempo',
    etiquetaCorta: 'Z3',
    rpeEquivalente: 6,
    color: '#FBBF24',
    descripcion: 'Aeróbico alto · cadencia sostenida',
  },
  {
    codigo: 'Z4',
    etiqueta: 'Z4 Alta',
    etiquetaCorta: 'Z4',
    rpeEquivalente: 8,
    color: '#FB923C',
    descripcion: 'Umbral · esfuerzo exigente continuo',
  },
  {
    codigo: 'Z5',
    etiqueta: 'Z5 Máxima',
    etiquetaCorta: 'Z5',
    rpeEquivalente: 10,
    color: '#F43F5E',
    descripcion: 'Sprint / VO2máx · pico de intensidad',
  },
];

const PALABRAS_CARDIO = [
  'stepmill',
  'escaladora',
  'stairmaster',
  'stairclimber',
  'stair climber',
  'cinta de correr',
  'cinta',
  'caminadora',
  'treadmill',
  'eliptica',
  'elliptical',
  'bicicleta estatica',
  'bicicleta reclinada',
  'bici estatica',
  'stationary bike',
  'recumbent bike',
  'spinning',
  'ciclo indoor',
  'air bike',
  'airbike',
  'assault bike',
  'comba',
  'salto de cuerda',
  'saltar la cuerda',
  'saltar a la cuerda',
  'jump rope',
  'skipping',
  'sprint',
  'trote',
  'trotar',
  'correr',
  'running',
  'jogging',
  'ski erg',
  'skierg',
  'ergometro',
  'remo ergometro',
  'remo indoor',
  'rowing machine',
  'jumping jack',
  'burpee',
  'battle rope',
  'cuerda de batalla',
  'cardio',
  'hiit',
  'andando en',
  'caminar en cinta',
  'caminata inclinada',
  'walking on stepmill',
  'walking on treadmill',
];

/**
 * Detecta si un nombre de ejercicio corresponde a cardio/resistencia.
 * Evita falsos positivos con ejercicios de fuerza (p. ej. "remo con barra", "zancadas caminando").
 */
export function esNombreCardio(nombre?: string | null): boolean {
  const norm = normalizarTexto(nombre || '');
  if (!norm) return false;
  const padded = ` ${norm} `;
  return PALABRAS_CARDIO.some((kw) => {
    const k = normalizarTexto(kw);
    if (!k) return false;
    return padded.includes(` ${k} `) || norm === k || (k.includes(' ') && norm.includes(k));
  });
}

/**
 * Determina si un ejercicio debe tratarse como cardio usando sus datos guardados,
 * metadatos musculares del catálogo o heurística por nombre.
 */
export function esEjercicioCardio(
  nombre?: string | null,
  gifInfo?: { muscle?: string | null; bodyPart?: string | null; id?: string | null } | null,
  banderaExplicita?: boolean
): boolean {
  if (banderaExplicita) return true;
  if (gifInfo) {
    const muscle = normalizarTexto(gifInfo.muscle || '');
    const bodyPart = normalizarTexto(gifInfo.bodyPart || '');
    const id = (gifInfo.id || '').toLowerCase();
    if (muscle === 'cardio' || bodyPart === 'cardio' || id.startsWith('cardio/')) {
      return true;
    }
  }
  return esNombreCardio(nombre);
}

export function parsearNumeroCardio(valor?: string | number | null): number {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor > 0 ? valor : 0;
  }
  if (!valor) return 0;
  const limpio = String(valor).trim().replace(',', '.');
  const num = Number(limpio);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

/**
 * Convierte entradas como "20", "12.5", "15:30" o "1:05:00" a minutos decimales.
 */
export function parsearTiempoAMinutos(valor?: string | number | null): number {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : 0;
  }
  const raw = String(valor || '').trim();
  if (!raw) return 0;

  if (raw.includes(':')) {
    const partes = raw.split(':').map((p) => Number(p.trim()));
    if (partes.some((p) => !Number.isFinite(p) || p < 0)) return 0;
    if (partes.length === 2) {
      const [mins, segs] = partes;
      const total = mins + segs / 60;
      return Math.round(total * 100) / 100;
    }
    if (partes.length === 3) {
      const [hrs, mins, segs] = partes;
      const total = hrs * 60 + mins + segs / 60;
      return Math.round(total * 100) / 100;
    }
    return 0;
  }

  const dec = Number(raw.replace(',', '.'));
  if (!Number.isFinite(dec) || dec <= 0) return 0;
  return Math.round(dec * 100) / 100;
}

export function minutosATextoMmss(minutos: number): string {
  if (!Number.isFinite(minutos) || minutos <= 0) return '';
  const totalSegs = Math.round(minutos * 60);
  const mins = Math.floor(totalSegs / 60);
  const segs = totalSegs % 60;
  return `${mins}:${String(segs).padStart(2, '0')}`;
}

export function formatearNumeroCardio(valor: number, decimalesMax = 1): string {
  if (!Number.isFinite(valor) || valor <= 0) return '0';
  const factor = 10 ** decimalesMax;
  const redondeado = Math.round(valor * factor) / factor;
  return Number.isInteger(redondeado)
    ? String(redondeado)
    : String(redondeado).replace('.', ',');
}

export function formatearTiempoCardioCompacto(minutos: number): string {
  if (!Number.isFinite(minutos) || minutos <= 0) return '—';
  if (minutos >= 60) {
    const hrs = Math.floor(minutos / 60);
    const resto = Math.round(minutos - hrs * 60);
    return resto > 0 ? `${hrs}h ${String(resto).padStart(2, '0')}m` : `${hrs}h`;
  }
  return `${formatearNumeroCardio(minutos, 1)} min`;
}

export function formatearDuracionCeldaCardio(
  valor?: string | null,
  modo: ModoTiempoCardio = 'min'
): string {
  const raw = (valor || '').trim();
  if (!raw) return '0';
  if (raw.includes(':')) return raw;
  const mins = parsearTiempoAMinutos(raw);
  if (mins <= 0) return '0';
  if (modo === 'mmss') return minutosATextoMmss(mins);
  return `${raw.replace(',', '.')} m`;
}

export function obtenerZonaIntensidad(valor?: string | null): ZonaIntensidadCardio | null {
  const norm = (valor || '').trim().toUpperCase();
  if (!norm) return null;
  const directa = ZONAS_INTENSIDAD_CARDIO.find((z) => z.codigo === norm);
  if (directa) return directa;
  const num = Number(norm.replace('RPE', '').trim().replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num <= 2.5) return ZONAS_INTENSIDAD_CARDIO[0];
  if (num <= 4.5) return ZONAS_INTENSIDAD_CARDIO[1];
  if (num <= 6.5) return ZONAS_INTENSIDAD_CARDIO[2];
  if (num <= 8.5) return ZONAS_INTENSIDAD_CARDIO[3];
  return ZONAS_INTENSIDAD_CARDIO[4];
}

/**
 * Convierte Z1..Z5 o RPE 1..10 en nivel numérico sobre 10 para comparaciones y progreso.
 */
export function intensidadANivelNumerico(valor?: string | number | null): number {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) && valor > 0 ? Math.min(10, Math.max(1, valor)) : 0;
  }
  const raw = (valor || '').trim().toUpperCase();
  if (!raw) return 0;
  const zona = ZONAS_INTENSIDAD_CARDIO.find((z) => z.codigo === raw);
  if (zona) return zona.rpeEquivalente;
  const num = Number(raw.replace('RPE', '').trim().replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(10, Math.max(1, Math.round(num * 10) / 10));
}

export function formatearIntensidadCardio(
  valor?: string | null,
  corto = false
): string {
  const raw = (valor || '').trim();
  if (!raw) return '';
  const norm = raw.toUpperCase();
  const zonaExacta = ZONAS_INTENSIDAD_CARDIO.find((z) => z.codigo === norm);
  if (zonaExacta) {
    return corto ? zonaExacta.etiquetaCorta : zonaExacta.etiqueta;
  }
  const num = Number(norm.replace('RPE', '').trim().replace(',', '.'));
  if (Number.isFinite(num) && num > 0) {
    return corto ? `RPE ${num}` : `RPE ${num}/10`;
  }
  return raw;
}

/**
 * Carga de entrenamiento cardio por split = minutos × factor de zona (Z1=1 .. Z5=5).
 * Permite medir progreso compuesto de Tiempo × Intensidad.
 */
export function calcularCargaCardioSplit(
  tiempoMin: number,
  intensidad?: string | null
): number {
  if (!Number.isFinite(tiempoMin) || tiempoMin <= 0) return 0;
  const nivel = intensidadANivelNumerico(intensidad);
  if (nivel <= 0) return 0;
  return Math.round(tiempoMin * (nivel / 2) * 10) / 10;
}

/** Completa velocidad y distancia cuando el split incluye tiempo y ritmo o velocidad. */
export function resolverMedidasCardio(datos: {
  tiempoMin: number;
  velocidad: number;
  distancia: number;
  ritmo?: string;
}): { velocidad: number; distancia: number } {
  const horas = datos.tiempoMin / 60;
  const ritmoMin = parsearTiempoAMinutos(datos.ritmo);
  let velocidad = datos.velocidad;
  let distancia = datos.distancia;
  if (velocidad <= 0 && ritmoMin > 0) velocidad = 60 / ritmoMin;
  if (velocidad <= 0 && horas > 0 && distancia > 0) velocidad = distancia / horas;
  if (distancia <= 0 && horas > 0 && velocidad > 0) distancia = velocidad * horas;
  return { velocidad, distancia };
}

export function formatearPreviaSplitCardio(split: {
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
}): string {
  const partes: string[] = [];
  if (split.tiempoCardio) {
    const t = split.tiempoCardio.includes(':')
      ? split.tiempoCardio
      : `${split.tiempoCardio}m`;
    partes.push(t);
  }
  if (split.velocidad) {
    partes.push(`${split.velocidad} km/h`);
  } else if (split.distancia) {
    partes.push(`${split.distancia} km`);
  } else if (split.nivelCardio) {
    partes.push(`Nv ${split.nivelCardio}`);
  } else if (split.ritmo) {
    partes.push(`${split.ritmo}/km`);
  }
  if (split.intensidad) {
    partes.push(formatearIntensidadCardio(split.intensidad, true));
  }
  return partes.join(' · ') || '—';
}
