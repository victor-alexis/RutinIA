/**
 * Utilidades puras para cambiar y resolver el orden de una lista de ejercicios
 * sin mutar el original. El orden se representa por la POSICIÓN dentro del
 * array; los elementos conservan su identidad (`id`) y todos sus datos.
 */

/**
 * Mueve un elemento de `desde` a `hasta` y devuelve una lista nueva.
 * Si los índices no son válidos o son iguales, devuelve una copia.
 */
export function reordenarEjercicios<T>(
  lista: readonly T[],
  desde: number,
  hasta: number
): T[] {
  if (desde === hasta) return [...lista];
  if (desde < 0 || hasta < 0) return [...lista];
  if (desde >= lista.length || hasta >= lista.length) return [...lista];

  const copia = [...lista];
  const [movido] = copia.splice(desde, 1);
  copia.splice(hasta, 0, movido);
  return copia;
}

/**
 * Igual que `reordenarEjercicios`, pero además escribe un campo `orden`
 * consecutivo (1..n) en cada elemento.
 */
export function reordenarConOrdenConsecutivo<T extends { orden?: number }>(
  lista: readonly T[],
  desde: number,
  hasta: number
): T[] {
  return reordenarEjercicios(lista, desde, hasta).map((item, idx) => ({
    ...item,
    orden: idx + 1,
  }));
}

function obtenerOrdenDesdeDetallesJson(detallesJson?: string | null): number | null {
  if (!detallesJson) return null;
  try {
    const parsed = JSON.parse(detallesJson);
    const ordenSesion = Number(parsed?.[0]?.ordenSesion);
    if (Number.isFinite(ordenSesion) && ordenSesion > 0) {
      return ordenSesion - 1;
    }
  } catch {
    // JSON antiguo o incompleto: se ignora.
  }
  return null;
}

/**
 * Ordena filas de ejercicios de una sesión por `orden` (columna BD de
 * `supabase/06_orden_registro.sql`) o, en su ausencia, por `ordenSesion`
 * serializado en `detalles_json`.
 *
 * - Si ninguna fila tiene orden explícito, conserva el orden recibido.
 * - Las filas sin orden quedan al final preservando su orden relativo.
 */
export function ordenarPorOrdenSesion<
  T extends {
    id?: string;
    creado_en?: string | null;
    orden?: number | null;
    detalles_json?: string | null;
  },
>(lista: readonly T[]): T[] {
  const conIndice = lista.map((item, idx) => {
    const ordenExplicito =
      typeof item.orden === 'number' && Number.isFinite(item.orden)
        ? item.orden
        : obtenerOrdenDesdeDetallesJson(item.detalles_json);
    return { item, idx, ordenExplicito };
  });

  const hayOrden = conIndice.some((entry) => entry.ordenExplicito !== null);
  if (!hayOrden) {
    const tieneFechasCreacion = lista.some((item) => Boolean(item.creado_en));
    if (!tieneFechasCreacion) return [...lista];
    return [...conIndice]
      .sort((a, b) => {
        const ca = a.item.creado_en || '';
        const cb = b.item.creado_en || '';
        if (ca && cb && ca !== cb) return ca.localeCompare(cb);
        return a.idx - b.idx;
      })
      .map((entry) => entry.item);
  }

  return conIndice
    .sort((a, b) => {
      const aOrd = a.ordenExplicito ?? Number.MAX_SAFE_INTEGER;
      const bOrd = b.ordenExplicito ?? Number.MAX_SAFE_INTEGER;
      if (aOrd !== bOrd) return aOrd - bOrd;
      const ca = a.item.creado_en || '';
      const cb = b.item.creado_en || '';
      if (ca && cb && ca !== cb) return ca.localeCompare(cb);
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}
