import { aISO, diasDeSemana } from './fechas';
import type { DatosActividad } from '../servicios/resumenActividad';

export type VistaActividad = { tipo: 'semana' | 'pendientes' | 'historial' | 'plan' | 'dia'; fecha?: string };

/** Las fechas sugeridas son días de la semana, incluso si hay varias rutinas ese día. */
export function calcularActividad(datos: DatosActividad | null, hoy: Date) {
  const dias = diasDeSemana(hoy).map(aISO);
  const fechaHoy = aISO(hoy);
  const entrenamientos = (datos?.entrenamientos || []).filter((r) => r.fecha <= fechaHoy);
  const fechas = new Set(entrenamientos.map((r) => r.fecha));
  const diasPlan = new Set((datos?.rutinasPlan || []).map((r) => r.dia_sugerido).filter((d): d is number => d != null && Number.isInteger(d) && d >= 0 && d < 7));
  const pendientes = dias.filter((d, i) => diasPlan.has(i) && d >= fechaHoy && !fechas.has(d));
  const omitidos = dias.filter((d, i) => diasPlan.has(i) && d < fechaHoy && !fechas.has(d));
  return {
    dias, fechaHoy, entrenamientos, fechas, pendientes, omitidos, diasPlan: diasPlan.size,
    diasSemana: dias.filter((d) => fechas.has(d)).length,
    totalPlan: datos?.planActivo ? entrenamientos.filter((r) => r.plan_id === datos.planActivo?.id).length : 0,
  };
}
