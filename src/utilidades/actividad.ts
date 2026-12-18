import { aISO, diasDeSemana } from './fechas';
import type { DatosActividad } from '../servicios/resumenActividad';

export type VistaActividad = { tipo: 'semana' | 'pendientes' | 'historial' | 'plan' | 'dia'; fecha?: string };

/** Resumen acumulado hasta la fecha seleccionada, inclusive. */
export function calcularActividad(datos: DatosActividad | null, fechaSeleccionada: Date) {
  const dias = diasDeSemana(fechaSeleccionada).map(aISO);
  const fechaHoy = aISO(fechaSeleccionada);
  const entrenamientos = (datos?.entrenamientos || []).filter((r) => r.fecha <= fechaHoy);
  const fechas = new Set(entrenamientos.map((r) => r.fecha));
  const diasPlan = new Set((datos?.rutinasPlan || []).map((r) => r.dia_sugerido).filter((d): d is number => d != null && Number.isInteger(d) && d >= 0 && d < 7));
  const planId = datos?.planActivo?.id;
  const fechasPlan = new Set(entrenamientos.filter((r) => planId && r.plan_id === planId).map((r) => r.fecha));
  const pendientes = dias.filter((d, i) => diasPlan.has(i) && d >= fechaHoy && !fechasPlan.has(d));
  const omitidos = dias.filter((d, i) => diasPlan.has(i) && d < fechaHoy && !fechasPlan.has(d));
  return {
    dias, fechaHoy, entrenamientos, fechas, pendientes, omitidos, diasPlan: diasPlan.size,
    diasSemana: dias.filter((d) => fechas.has(d)).length,
    totalPlan: planId ? entrenamientos.filter((r) => r.plan_id === planId).length : 0,
  };
}
