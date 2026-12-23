import type { SesionHistorialEjercicio } from '../servicios/registros';

export type SugerenciaSobrecarga = {
  nombre: string;
  texto: string;
};

function formatearNumero(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : String(Math.round(valor * 10) / 10);
}

/**
 * Calcula una recomendación concisa de sobrecarga progresiva a partir de la
 * última sesión registrada de un ejercicio (fuerza / hipertrofia).
 */
export function calcularSugerenciaSobrecarga(
  sesion: SesionHistorialEjercicio,
  nombre: string
): SugerenciaSobrecarga | null {
  if (!sesion || sesion.esCardio) return null;

  const seriesValidas = sesion.series.filter(
    (s) => s.estado !== 'no_hecha' && (s.completado || s.repsD > 0 || s.repsI > 0)
  );

  const alcanzoTopeRango = (() => {
    if (seriesValidas.length === 0) return false;
    const conRango = seriesValidas.filter((s) => s.repsMax != null && s.repsMax > 0);
    if (conRango.length > 0) {
      return conRango.every((s) => {
        const reps = Math.max(s.repsD || 0, s.repsI || 0);
        return reps >= (s.repsMax as number);
      });
    }
    return false;
  })();

  if (sesion.usaPlacas && sesion.mejorPlacas > 0 && sesion.repsMejorPlacas > 0) {
    const subir = alcanzoTopeRango || sesion.repsMejorPlacas >= 12;
    const texto = subir
      ? `Última vez ${sesion.mejorPlacas} pl × ${sesion.repsMejorPlacas} · prueba ${sesion.mejorPlacas + 1} pl`
      : `Supera ${sesion.repsMejorPlacas + 1} reps con ${sesion.mejorPlacas} pl`;
    return { nombre, texto };
  }

  if (sesion.mejorPeso > 0 && sesion.repsMejorPeso > 0) {
    const pesoTexto = formatearNumero(sesion.mejorPeso);
    const siguientePeso = formatearNumero(sesion.mejorPeso + 2.5);
    const subir = alcanzoTopeRango || sesion.repsMejorPeso >= 12;
    const texto = subir
      ? `Última vez ${pesoTexto} kg × ${sesion.repsMejorPeso} · prueba ${siguientePeso} kg`
      : `Supera ${sesion.repsMejorPeso + 1} reps con ${pesoTexto} kg`;
    return { nombre, texto };
  }

  return null;
}
