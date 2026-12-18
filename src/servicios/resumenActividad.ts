import { supabase } from '../biblioteca/supabase';
import { PlanEntrenamiento, Rutina } from '../tipos';
import { guardarCacheLocal, obtenerCacheLocal, obtenerNamespaceDatos } from '../utilidades/almacenamientoLocal';
import { filtrarPorPropietario, obtenerUsuarioIdActual } from '../utilidades/usuario';
import { listarPlanes, listarRutinasDePlan } from './planes';

export type EntrenamientoCompletado = {
  id: string;
  fecha: string;
  rutina_id: string | null;
  rutina_nombre: string | null;
  plan_id: string | null;
};

export type DatosActividad = {
  entrenamientos: EntrenamientoCompletado[];
  planActivo: PlanEntrenamiento | null;
  rutinasPlan: Rutina[];
};

/** Consulta el historial ligero completo, incluyendo instalaciones con límite de filas. */
export async function obtenerDatosActividad(): Promise<DatosActividad> {
  const namespace = obtenerNamespaceDatos();
  const usuarioId = await obtenerUsuarioIdActual();
  const cargarHistorial = async () => {
    try {
      const filas: EntrenamientoCompletado[] = [];
      const tamano = 500;
      for (let desde = 0; ; desde += tamano) {
        const { data, error } = await filtrarPorPropietario(
          supabase.from('registros_entrenamiento')
            .select('id, fecha, rutina_id, rutina_nombre, plan_id')
            .eq('completado', true),
          usuarioId
        ).order('fecha').order('id').range(desde, desde + tamano - 1);
        if (error) throw error;
        const lote = (data || []) as EntrenamientoCompletado[];
        filas.push(...lote);
        if (lote.length < tamano) break;
      }
      // Las notas y actividades sin rutina no cuentan como entrenamientos.
      const entrenamientos = filas.filter((r) => r.rutina_id || r.rutina_nombre);
      if (namespace === obtenerNamespaceDatos()) {
        await guardarCacheLocal('historial_actividad', entrenamientos);
      }
      return entrenamientos;
    } catch (error) {
      console.warn('No se pudo actualizar el historial de actividad:', error);
      return namespace === obtenerNamespaceDatos()
        ? (await obtenerCacheLocal<EntrenamientoCompletado[]>('historial_actividad')) || []
        : [];
    }
  };
  const [entrenamientos, planes] = await Promise.all([cargarHistorial(), listarPlanes()]);
  const planActivo = planes.find((p) => p.activo && !p.archivado) || null;
  const rutinasPlan = planActivo ? await listarRutinasDePlan(planActivo.id) : [];
  return { entrenamientos, planActivo, rutinasPlan };
}
