import type { CargaSerie, ModoMetricaCardio, ModoTiempoCardio, TipoCarga, TipoSerieRegistro } from '../../tipos';
import type { CampoEntrenamiento } from './TecladoEntrenamientoInteligente';

export type FocusTeclado = {
  ejIdx: number;
  sIdx: number;
  campo: CampoEntrenamiento;
  dropIdx?: number;
} | null;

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
  superserieGrupoId?: string | null;
};

export type SerieHistorica = {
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

export type HistoricoEjercicio = {
  fechaFormateada: string;
  series: SerieHistorica[];
};

export type HistoricoMap = Record<string, HistoricoEjercicio>;

export type ConfirmacionPermanenteData = {
  ejIdx: number;
  nombreOriginal: string;
  nombreRutinaOriginal: string;
  nuevoNombre: string;
  ejercicioAnterior: EjercicioState;
  ejercicioNuevo: EjercicioState;
};

export type ConfirmacionEliminarData = {
  ejIdx: number;
  nombre: string;
  mensaje: string;
};

export type ConfirmacionDuplicadoData = {
  nombre: string;
  modo: 'solo_hoy' | 'rutina';
  posicion: number;
};

export type SheetActivo =
  | { tipo: 'alcance_agregar'; modo: 'solo_hoy' | 'rutina'; posicion: 'final' | 'despues' }
  | { tipo: 'serie_menu'; ejIdx: number; sIdx: number }
  | { tipo: 'ejercicio_menu'; ejIdx: number }
  | { tipo: 'reemplazo_menu'; ejIdx: number }
  | { tipo: 'confirm_permanente'; data: ConfirmacionPermanenteData }
  | { tipo: 'confirm_eliminar'; data: ConfirmacionEliminarData }
  | { tipo: 'confirm_duplicado'; data: ConfirmacionDuplicadoData }
  | null;
