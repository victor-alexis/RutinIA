import { supabase } from '../biblioteca/supabase';
import { PlanEntrenamiento, Rutina } from '../tipos';
import { guardarCacheLocal, obtenerCacheLocal, obtenerNamespaceDatos } from '../utilidades/almacenamientoLocal';
import { filtrarPorPropietario, obtenerUsuarioIdActual } from '../utilidades/usuario';
import { listarPlanes, listarRutinasDePlan } from './planes';
import { parsearNotasSesion } from '../utilidades/notasSesion';
import { aISO } from '../utilidades/fechas';
import { obtenerRevisionDatos } from '../utilidades/sincronizacion';

export type EntrenamientoCompletado = {
  id: string;
  fecha: string;
  rutina_id: string | null;
  rutina_nombre: string | null;
  plan_id: string | null;
  plan_nombre?: string | null;
  duracionSegundos?: number;
};

export type DatosActividad = {
  entrenamientos: EntrenamientoCompletado[];
  planActivo: PlanEntrenamiento | null;
  rutinasPlan: Rutina[];
  estadoHistorial: 'actualizado' | 'cache' | 'sin_datos';
};

type FilaActividad = {
  id: string;
  fecha: string;
  rutina_id: string | null;
  rutina_nombre: string | null;
  plan_id: string | null;
  plan_nombre: string | null;
  completado: boolean;
  notas: string | null;
  rutinas: { nombre: string; plan_id: string | null } | null;
  planes_entrenamiento: { nombre: string } | null;
  ejercicios_registro?: { nombre: string; completado: boolean }[];
};

let cargaCompartida: { clave: string; promesa: Promise<DatosActividad> } | null = null;

/** Comparte consultas simultáneas de la misma cuenta y revisión. */
export function obtenerDatosActividad(): Promise<DatosActividad> {
  const clave = `${obtenerNamespaceDatos()}|${obtenerRevisionDatos()}|${aISO(new Date())}`;
  if (cargaCompartida?.clave === clave) return cargaCompartida.promesa;
  const promesa = cargarDatosActividad().finally(() => {
    if (cargaCompartida?.promesa === promesa) cargaCompartida = null;
  });
  cargaCompartida = { clave, promesa };
  return promesa;
}

/** Consulta el historial ligero completo, incluyendo instalaciones con límite de filas. */
async function cargarDatosActividad(): Promise<DatosActividad> {
  const namespace = obtenerNamespaceDatos();
  const usuarioId = await obtenerUsuarioIdActual();
  const cargarHistorial = async (): Promise<Pick<DatosActividad, 'entrenamientos' | 'estadoHistorial'>> => {
    try {
      const filas: FilaActividad[] = [];
      const tamano = 500;
      // Incluye registros antiguos cuyos ejercicios se completaron individualmente.
      const hasta = aISO(new Date());
      for (const completado of [true, false]) {
        const select = '*, rutinas(nombre, plan_id), planes_entrenamiento(nombre), ejercicios_registro(nombre, completado)';
        for (let desde = 0; ; desde += tamano) {
          const { data, error } = await filtrarPorPropietario(
            supabase.from('registros_entrenamiento').select(select).eq('completado', completado),
            usuarioId
          ).lte('fecha', hasta).order('fecha').order('id').range(desde, desde + tamano - 1);
          if (error) throw error;
          const lote = (data || []) as unknown as FilaActividad[];
          filas.push(...lote);
          if (lote.length < tamano) break;
        }
      }
      const entrenamientos = filas
        .filter((r) => {
          const ejercicios = (r.ejercicios_registro || []).filter((e) => !e.nombre.startsWith('📌'));
          return Boolean(r.rutina_id || r.rutina_nombre || r.rutinas?.nombre || ejercicios.length) &&
            (r.completado || (ejercicios.length > 0 && ejercicios.every((e) => e.completado)));
        })
        .map((r): EntrenamientoCompletado => ({
          id: r.id, fecha: r.fecha, rutina_id: r.rutina_id,
          rutina_nombre: r.rutina_nombre || r.rutinas?.nombre || null,
          plan_id: r.plan_id || r.rutinas?.plan_id || null,
          plan_nombre: r.plan_nombre || r.planes_entrenamiento?.nombre || null,
          duracionSegundos: parsearNotasSesion(r.notas).duracionSegundos || undefined,
        }))
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
      if (namespace === obtenerNamespaceDatos()) {
        await guardarCacheLocal('historial_actividad_v2', entrenamientos);
      }
      return { entrenamientos, estadoHistorial: 'actualizado' as const };
    } catch (error) {
      console.warn('No se pudo actualizar el historial de actividad:', error);
      const cache = namespace === obtenerNamespaceDatos()
        ? await obtenerCacheLocal<EntrenamientoCompletado[]>('historial_actividad_v2') : null;
      return { entrenamientos: cache || [], estadoHistorial: cache ? 'cache' : 'sin_datos' };
    }
  };
  const [historial, planes] = await Promise.all([cargarHistorial(), listarPlanes()]);
  const planActivo = planes.find((p) => p.activo && !p.archivado) || null;
  const rutinasPlan = planActivo ? await listarRutinasDePlan(planActivo.id) : [];
  historial.entrenamientos = historial.entrenamientos.map((r) => ({
    ...r,
    plan_nombre: r.plan_nombre || (r.plan_id === planActivo?.id ? planActivo?.nombre : null),
  }));
  return { ...historial, planActivo, rutinasPlan };
}
