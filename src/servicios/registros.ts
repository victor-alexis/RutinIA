import { supabase } from '../biblioteca/supabase';
import {
  Registro,
  Rutina,
  CargaSerie,
  ResumenEntrenamientoSaludo,
  ModoMetricaCardio,
  ModoTiempoCardio,
  TipoSerieRegistro,
} from '../tipos';
import {
  guardarCacheLocal,
  leerLocal,
  listarSufijosLocales,
  obtenerCacheLocal,
} from '../utilidades/almacenamientoLocal';
import { filtrarPorPropietario, obtenerUsuarioIdActual } from '../utilidades/usuario';
import { parsearEjercicioInfo } from '../utilidades/ejercicios';
import {
  calcularCargaCardioSplit,
  formatearIntensidadCardio,
  intensidadANivelNumerico,
  parsearNumeroCardio,
  parsearTiempoAMinutos,
  resolverMedidasCardio,
} from '../utilidades/cardio';
import {
  PREFIJO_NOTA_EJERCICIO,
  PREFIJO_OBSERVACIONES,
  formatearNotaEjercicio,
  parsearNotaEjercicio,
  parsearNotasSesion,
  serializarNotasSesion,
} from '../utilidades/notasSesion';

/** Obtiene el usuario_id del usuario autenticado, o null si no hay sesión. */
const getUsuarioId = obtenerUsuarioIdActual;

const CACHE_RESUMEN_SALUDO = 'resumen_saludo_reciente';

/**
 * Obtiene una versión mínima de los registros de un rango para calcular el
 * saludo dinámico del home (racha, sesiones de la semana, rutinas pendientes
 * de hoy) sin cargar el detalle pesado de ejercicios y planes.
 */
export async function resumenEntrenamientosDeRango(
  desde: string,
  hasta: string
): Promise<ResumenEntrenamientoSaludo[]> {
  try {
    const usuarioId = await getUsuarioId();
    const { data, error } = await filtrarPorPropietario(
      supabase
        .from('registros_entrenamiento')
        .select(
          'fecha, completado, rutina_id, rutina_nombre, rutinas(nombre), ejercicios_registro(completado)'
        ),
      usuarioId
    )
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha', { ascending: true });

    if (error) throw error;

    const res = ((data ?? []) as any[]).map((item): ResumenEntrenamientoSaludo => {
      const ejercicios = Array.isArray(item.ejercicios_registro)
        ? item.ejercicios_registro
        : [];
      const todosEjerciciosCompletados =
        ejercicios.length > 0 &&
        ejercicios.every((ejercicio: any) => Boolean(ejercicio?.completado));
      const nombreRutina = item.rutina_nombre || item.rutinas?.nombre || null;

      return {
        fecha: item.fecha,
        completado: Boolean(item.completado) || todosEjerciciosCompletados,
        tieneRutina: Boolean(item.rutina_id || nombreRutina),
        nombreRutina,
      };
    });

    await guardarCacheLocal(CACHE_RESUMEN_SALUDO, res);
    return res;
  } catch {
    const cache = await obtenerCacheLocal<ResumenEntrenamientoSaludo[]>(
      CACHE_RESUMEN_SALUDO
    );
    return cache || [];
  }
}

export async function registrosDeRango(desde: string, hasta: string): Promise<Registro[]> {
  try {
    const usuarioId = await getUsuarioId();
    const { data, error } = await filtrarPorPropietario(
      supabase
        .from('registros_entrenamiento')
        .select('*, rutinas(nombre, plan_id, dia_sugerido), planes_entrenamiento(*), ejercicios_registro(*)'),
      usuarioId
    )
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha', { ascending: true });

    if (error) throw error;
    const res = (data ?? []) as Registro[];

    await guardarCacheLocal(`registros_${desde}_${hasta}`, res);
    return res;
  } catch {
    console.warn('Sin conexión, cargando registros locales...');
    const cache = await obtenerCacheLocal<Registro[]>(`registros_${desde}_${hasta}`);
    if (cache && cache.length > 0) return cache;

    // Fallback inteligente: buscar en cualquier rango cacheado de esta cuenta
    try {
      const sufijos = await listarSufijosLocales();
      const regKeys = sufijos.filter((k) => k.startsWith('registros_'));
      for (const k of regKeys) {
        const raw = await leerLocal(k);
        if (raw) {
          const arr = JSON.parse(raw) as Registro[];
          const filtrados = arr.filter((r) => r.fecha >= desde && r.fecha <= hasta);
          if (filtrados.length > 0) return filtrados;
        }
      }
    } catch {
      // Ignorar fallback
    }

    return cache || [];
  }
}

// Copia los ejercicios de la rutina a cada fecha elegida, congelando nombres de plan y rutina
export async function agregarRutinaAFechas(
  rutina: Rutina,
  fechas: string[],
  opciones?: {
    planId?: string | null;
    planNombre?: string | null;
    rutinaNombre?: string | null;
  }
) {
  const usuarioId = await getUsuarioId();
  const ejercicios = rutina.ejercicios_rutina || [];

  const targetPlanId = opciones?.planId !== undefined ? opciones.planId : rutina.plan_id ?? null;
  const targetPlanNombre = opciones?.planNombre !== undefined
    ? opciones.planNombre
    : rutina.planes_entrenamiento?.nombre ?? null;
  const targetRutinaNombre = opciones?.rutinaNombre || rutina.nombre;

  for (const fecha of fechas) {
    try {
      const regData: any = {
        fecha,
        plan_id: targetPlanId,
        plan_nombre: targetPlanNombre,
        rutina_nombre: targetRutinaNombre,
      };
      if (rutina.id && !rutina.id.startsWith('local_')) {
        regData.rutina_id = rutina.id;
      }
      if (usuarioId) regData.usuario_id = usuarioId;

      const { data: reg, error } = await supabase
        .from('registros_entrenamiento')
        .insert(regData)
        .select()
        .single();

      if (error) throw error;

      if (ejercicios.length > 0 && reg) {
        const filas = ejercicios.map((e) => {
          const fila: any = {
            registro_id: reg.id,
            nombre: e.nombre,
            series: e.series,
            repeticiones: e.repeticiones,
            peso: e.peso,
            completado: false,
          };
          if (usuarioId) fila.usuario_id = usuarioId;
          return fila;
        });
        const { error: errEjs } = await supabase.from('ejercicios_registro').insert(filas);
        if (errEjs) throw errEjs;
      }
    } catch (err: any) {
      console.warn('Error vinculando rutina a fecha en Supabase:', err);
      throw new Error(`No se pudo vincular la rutina a la fecha ${fecha}: ${err?.message ?? err}`);
    }
  }
}


// Desvincula/elimina un registro completo de rutina o actividad del día
export async function eliminarRegistroRutina(registroId: string) {
  // Paso 1: limpiar ejercicios_registro hijos (por si la FK no tiene CASCADE)
  try {
    await supabase.from('ejercicios_registro').delete().eq('registro_id', registroId);
  } catch {
    // Si la FK CASCADE ya lo limpió o no existe, continuar
  }

  // Paso 2: eliminar el registro de entrenamiento
  const { error } = await supabase
    .from('registros_entrenamiento')
    .delete()
    .eq('id', registroId);
  if (error) throw new Error(`No se pudo desvincular la rutina del día: ${error.message}`);
}

// Actividad suelta
export async function agregarActividad(
  fecha: string,
  nombre: string,
  series: number | null,
  repeticiones: number | null,
  peso: number | null = null
) {
  const usuarioId = await getUsuarioId();

  const { data: existente } = await filtrarPorPropietario(
    supabase
      .from('registros_entrenamiento')
      .select('id')
      .eq('fecha', fecha)
      .is('rutina_id', null),
    usuarioId
  )
    .limit(1)
    .maybeSingle();

  let registroId = existente?.id as string | undefined;
  if (!registroId) {
    const regData: any = { fecha };
    if (usuarioId) regData.usuario_id = usuarioId;

    const { data, error } = await supabase
      .from('registros_entrenamiento')
      .insert(regData)
      .select()
      .single();
    if (error) throw error;
    registroId = data.id;
  }

  const ejData: any = { registro_id: registroId, nombre, series, repeticiones, peso };
  if (usuarioId) ejData.usuario_id = usuarioId;

  const { error } = await supabase.from('ejercicios_registro').insert(ejData);
  if (error) throw error;
}

// Guardar nota del día
export async function guardarNotaDelDia(fecha: string, textoNota: string) {
  await agregarActividad(fecha, `📌 ${textoNota}`, null, null, null);
}

export async function actualizarEjecucionEjercicio(
  id: string,
  datos: {
    nombre?: string;
    series?: number | null;
    repeticiones?: number | null;
    peso?: number | null;
    completado?: boolean;
    ejercicio_nombre?: string | null;
    sustituye_a_ejercicio_id?: string | null;
    sustituye_a_nombre?: string | null;
    sustitucion_alcance?: 'solo_hoy' | 'rutina' | null;
    reps_parciales?: number;
    drops?: any[];
    detalles_json?: string | null;
  }
) {
  let { error } = await supabase.from('ejercicios_registro').update(datos).eq('id', id);
  if (
    error &&
    datos.detalles_json !== undefined &&
    faltaColumnaDetallesJson(error)
  ) {
    const { detalles_json: _detalles, ...datosCompatibles } = datos;
    ({ error } = await supabase.from('ejercicios_registro').update(datosCompatibles).eq('id', id));
  }
  if (error) throw error;
}

/**
 * Guarda el orden de la sesión en `ejercicios_registro.orden` (best-effort).
 * Si la columna aún no existe (migración 06 pendiente), omite el campo sin
 * romper el guardado de la sesión; el orden sigue conservándose en
 * `detalles_json.ordenSesion` y en el borrador local.
 */
export async function actualizarOrdenEjerciciosRegistro(
  items: { id: string; orden: number }[]
): Promise<void> {
  if (items.length === 0) return;

  for (const item of items) {
    try {
      const { error } = await supabase
        .from('ejercicios_registro')
        .update({ orden: item.orden })
        .eq('id', item.id);

      if (!error) continue;

      const columnaAusente =
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        /orden/i.test(error.message || '');
      if (columnaAusente) {
        console.warn(
          'La columna orden no existe en ejercicios_registro; se omite el orden de la sesión.'
        );
        return;
      }

      console.warn(
        'No se pudo guardar el orden de un ejercicio de la sesión:',
        error.message
      );
    } catch (err) {
      console.warn('No se pudo guardar el orden de un ejercicio de la sesión:', err);
    }
  }
}

/** Crea una fila del ejercicio recién añadido en el registro del día. */
export async function crearEjercicioRegistroSesion(datos: {
  registroId: string;
  nombre: string;
  series: number;
  repeticiones?: number | null;
  peso?: number | null;
  completado?: boolean;
  ejercicio_nombre?: string | null;
  reps_parciales?: number;
  drops?: any[];
  sustituye_a_nombre?: string | null;
  sustituye_a_ejercicio_id?: string | null;
  sustitucion_alcance?: 'solo_hoy' | 'rutina' | null;
  detalles_json?: string | null;
}): Promise<string> {
  const usuarioId = await getUsuarioId();
  const fila: Record<string, unknown> = {
    registro_id: datos.registroId,
    nombre: datos.nombre,
    series: datos.series,
    repeticiones: datos.repeticiones ?? null,
    peso: datos.peso ?? null,
    completado: datos.completado ?? false,
    ejercicio_nombre: datos.ejercicio_nombre ?? datos.nombre,
    reps_parciales: datos.reps_parciales ?? 0,
    drops: datos.drops ?? [],
    sustituye_a_nombre: datos.sustituye_a_nombre ?? null,
    sustituye_a_ejercicio_id: datos.sustituye_a_ejercicio_id ?? null,
    sustitucion_alcance: datos.sustitucion_alcance ?? null,
  };
  if (datos.detalles_json !== undefined) fila.detalles_json = datos.detalles_json;
  if (usuarioId) fila.usuario_id = usuarioId;
  let { data, error } = await supabase.from('ejercicios_registro').insert(fila as any).select('id').single();
  if (error && 'detalles_json' in fila && faltaColumnaDetallesJson(error)) {
    const { detalles_json: _detalles, ...filaCompatible } = fila;
    ({ data, error } = await supabase.from('ejercicios_registro').insert(filaCompatible as any).select('id').single());
  }
  if (error) throw error;
  return data!.id;
}

/**
 * Elimina filas de ejercicios que ya no forman parte de la sesión guardada.
 * Es la red de seguridad para sustituciones/eliminaciones: evita que el
 * ejercicio anterior quede huérfano en la base de datos y reaparezca en el
 * historial. Nunca toca las filas de notas (📌).
 */
export async function eliminarEjerciciosObsoletos(
  registroId: string,
  idsConservados: string[]
): Promise<void> {
  if (idsConservados.length === 0) return;

  const { data, error } = await supabase
    .from('ejercicios_registro')
    .select('id, nombre')
    .eq('registro_id', registroId);

  if (error) {
    console.warn('No se pudieron revisar ejercicios obsoletos:', error.message);
    return;
  }

  const ids = new Set(idsConservados);
  const idsObsoletos = (data ?? [])
    .filter((fila) => {
      if (ids.has(fila.id)) return false;
      const nombre = fila.nombre || '';
      return (
        !nombre.startsWith(PREFIJO_OBSERVACIONES) &&
        !nombre.startsWith(PREFIJO_NOTA_EJERCICIO)
      );
    })
    .map((fila) => fila.id);

  if (idsObsoletos.length === 0) return;

  const { error: errorDelete } = await supabase
    .from('ejercicios_registro')
    .delete()
    .in('id', idsObsoletos);

  if (errorDelete) {
    console.warn('No se pudieron eliminar ejercicios obsoletos:', errorDelete.message);
  }
}

export async function actualizarEstadoRegistro(
  registroId: string,
  datos: {
    completado?: boolean;
    plan_id?: string | null;
    plan_nombre?: string | null;
    rutina_nombre?: string | null;
    notas?: string | null;
  }
) {
  const updateData: any = {};
  if (datos.completado !== undefined) updateData.completado = datos.completado;
  if (datos.plan_id !== undefined) updateData.plan_id = datos.plan_id;
  if (datos.plan_nombre !== undefined) updateData.plan_nombre = datos.plan_nombre;
  if (datos.rutina_nombre !== undefined) updateData.rutina_nombre = datos.rutina_nombre;
  if (datos.notas !== undefined) updateData.notas = datos.notas;

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabase
      .from('registros_entrenamiento')
      .update(updateData)
      .eq('id', registroId);
    if (error) throw error;
  }
}

/**
 * Guarda la nota general de una sesión y su duración real.
 * La nota visible se mantiene además como fila 📌 para que Inicio y Calendario
 * la sigan mostrando sin cambios. Se actualiza la fila existente en lugar de
 * insertar duplicados cada vez que se guarda o edita la sesión.
 */
export async function guardarNotaSesion(
  registroId: string,
  nota: string | null | undefined,
  duracionSegundos?: number | null
) {
  const texto = (nota || '').trim();
  const notasSerializadas = serializarNotasSesion(texto, duracionSegundos);

  const { error } = await supabase
    .from('registros_entrenamiento')
    .update({ notas: notasSerializadas })
    .eq('id', registroId);
  if (error) throw error;

  const { data: existentes, error: errorSelect } = await supabase
    .from('ejercicios_registro')
    .select('id')
    .eq('registro_id', registroId)
    .like('nombre', `${PREFIJO_OBSERVACIONES}%`)
    .order('creado_en', { ascending: true });
  if (errorSelect) throw errorSelect;

  if (!texto) {
    if (existentes && existentes.length > 0) {
      const { error: errorDelete } = await supabase
        .from('ejercicios_registro')
        .delete()
        .in('id', existentes.map((fila) => fila.id));
      if (errorDelete) throw errorDelete;
    }
    return;
  }

  const nombre = `${PREFIJO_OBSERVACIONES}${texto}`;
  if (existentes && existentes.length > 0) {
    const [primera, ...sobrantes] = existentes;
    const { error: errorUpdate } = await supabase
      .from('ejercicios_registro')
      .update({ nombre })
      .eq('id', primera.id);
    if (errorUpdate) throw errorUpdate;

    if (sobrantes.length > 0) {
      const { error: errorDelete } = await supabase
        .from('ejercicios_registro')
        .delete()
        .in('id', sobrantes.map((fila) => fila.id));
      if (errorDelete) throw errorDelete;
    }
  } else {
    const { error: errorInsert } = await supabase.from('ejercicios_registro').insert({
      registro_id: registroId,
      nombre,
      series: null,
      repeticiones: null,
      peso: null,
    });
    if (errorInsert) throw errorInsert;
  }
}

/**
 * Sincroniza las notas de ejercicio de una sesión.
 * Cada nota vive como fila 📌 [ENTRENAMIENTO] <ejercicio>: <nota>, así que
 * siempre se muestra junto al nombre del ejercicio al que pertenece.
 */
export async function sincronizarNotasEjercicios(
  registroId: string,
  notas: { nombre: string; nota?: string | null }[]
) {
  const { data: existentes, error: errorSelect } = await supabase
    .from('ejercicios_registro')
    .select('id, nombre, ejercicio_nombre')
    .eq('registro_id', registroId)
    .like('nombre', `${PREFIJO_NOTA_EJERCICIO}%`);
  if (errorSelect) throw errorSelect;

  const porEjercicio = new Map<string, { id: string; nombre: string; ejercicio_nombre?: string | null }>();
  for (const fila of existentes || []) {
    const parsed = parsearNotaEjercicio(fila as any);
    if (parsed) porEjercicio.set(parsed.nombreEjercicio.trim().toLowerCase(), fila as any);
  }

  const nombresSesion = new Set(
    notas.map((item) => item.nombre.trim().toLowerCase())
  );

  for (const item of notas) {
    const key = item.nombre.trim().toLowerCase();
    const existente = porEjercicio.get(key);
    const texto = (item.nota || '').trim();

    if (!texto) {
      if (existente) {
        const { error } = await supabase
          .from('ejercicios_registro')
          .delete()
          .eq('id', existente.id);
        if (error) throw error;
      }
      continue;
    }

    const nombreFila = formatearNotaEjercicio(item.nombre, texto);
    if (existente) {
      const { error } = await supabase
        .from('ejercicios_registro')
        .update({ nombre: nombreFila, ejercicio_nombre: item.nombre })
        .eq('id', existente.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('ejercicios_registro').insert({
        registro_id: registroId,
        nombre: nombreFila,
        ejercicio_nombre: item.nombre,
        series: null,
        repeticiones: null,
        peso: null,
      });
      if (error) throw error;
    }
  }

  // Limpia notas huérfanas de ejercicios que ya no pertenecen a la sesión.
  for (const [key, fila] of porEjercicio.entries()) {
    if (!nombresSesion.has(key)) {
      const { error } = await supabase
        .from('ejercicios_registro')
        .delete()
        .eq('id', fila.id);
      if (error) throw error;
    }
  }
}

export async function eliminarEjercicio(id: string) {
  const { error } = await supabase.from('ejercicios_registro').delete().eq('id', id);
  if (error) throw error;
}

// Obtener la sesión anterior más reciente de una rutina para referencia de pesos/reps
export async function obtenerHistorialPrevioRutina(
  rutinaId?: string | null,
  fechaActual?: string
): Promise<Registro | null> {
  if (!rutinaId || rutinaId.startsWith('local_')) return null;

  try {
    const usuarioId = await getUsuarioId();
    let query = filtrarPorPropietario(
      supabase
        .from('registros_entrenamiento')
        .select('*, rutinas(nombre), ejercicios_registro(*)')
        .eq('rutina_id', rutinaId)
        .eq('completado', true),
      usuarioId
    )
      .order('fecha', { ascending: false })
      .limit(3);

    if (fechaActual) {
      query = query.lt('fecha', fechaActual);
    }

    const { data, error } = await query;
    if (error || !data || data.length === 0) return null;

    // Retorna la sesión anterior más reciente
    return data[0] as Registro;
  } catch (err) {
    console.warn('Error obteniendo historial previo de rutina:', err);
    return null;
  }
}

// Obtener el historial previo de un ejercicio específico (para recálculo tras intercambiar ejercicio)
export async function obtenerHistorialPrevioEjercicio(
  nombreEjercicio: string,
  fechaActual?: string
): Promise<{ fechaFormateada: string; series: any[] } | null> {
  if (!nombreEjercicio.trim()) return null;

  try {
    const nombreLimpio = nombreEjercicio.trim().replace(/^\[U(NILATERAL)?\]\s*/i, '');
    const usuarioId = await getUsuarioId();

    let query = filtrarPorPropietario(
      supabase
        .from('ejercicios_registro')
        .select('*, registros_entrenamiento!inner(fecha, completado)')
        .eq('registros_entrenamiento.completado', true)
        .ilike('nombre', `%${nombreLimpio}%`),
      usuarioId
    )
      .order('creado_en', { ascending: false })
      .limit(5);

    const { data, error } = await query;
    if (error || !data || data.length === 0) return null;

    for (const item of data) {
      const fechaReg = (item as any).registros_entrenamiento?.fecha;
      if (fechaActual && fechaReg && fechaReg >= fechaActual) {
        continue;
      }

      const parsedItem = parsearEjercicioInfo({
        nombre: item.nombre,
        detalles_json: (item as any).detalles_json ?? null,
      });
      if (parsedItem.detallesSets.length > 0 || (item as any).detalles_json) {
        let detallesCarga: any[] = [];
        try { detallesCarga = JSON.parse((item as any).detalles_json || '[]'); } catch { detallesCarga = []; }
        const esCardioHist =
          parsedItem.esCardio || detallesCarga.some((d) => Boolean(d?.esCardio));
        const baseSets =
          parsedItem.detallesSets.length > 0
            ? parsedItem.detallesSets
            : detallesCarga.map((_, idx) => ({ setNum: idx + 1, resumen: '', completado: Boolean(item.completado) } as any));
        const seriesPrevias = baseSets.flatMap((ds: any, setIdx: number) => {
          const detJson = detallesCarga[setIdx] || {};
          const estado = detJson.estado || ds.estado || 'normal';
          if (estado === 'no_hecha') return [];

          if (esCardioHist || detJson.esCardio || ds.esCardio) {
            return {
              peso: '',
              reps: '',
              rir: '',
              nota: ds.nota || '',
              esCardio: true,
              tiempoCardio: detJson.tiempo ? String(detJson.tiempo) : ds.tiempoCardio || '',
              velocidad: detJson.velocidad ? String(detJson.velocidad) : ds.velocidad || '',
              distancia: detJson.distancia ? String(detJson.distancia) : ds.distancia || '',
              ritmo: detJson.ritmo ? String(detJson.ritmo) : ds.ritmo || '',
              nivelCardio: detJson.nivelCardio ? String(detJson.nivelCardio) : ds.nivelCardio || '',
              intensidad: detJson.intensidad ? String(detJson.intensidad) : ds.intensidad || '',
              modoTiempo: detJson.modoTiempo,
              modoMetricaCardio: detJson.modoMetricaCardio,
            };
          }

          return {
            peso: ds.pesoD || (item.peso ? item.peso.toString() : ''),
            pesoI: ds.pesoI || '',
            reps: ds.repsD || (item.repeticiones ? item.repeticiones.toString() : ''),
            repsI: ds.repsI || '',
            repsMin: detJson.repsMin ?? ds.repsMin,
            repsMax: detJson.repsMax ?? ds.repsMax,
            rir: ds.rir || '',
            nota: ds.nota || '',
            repsParciales: ds.repsParciales || 0,
            esDropset: Boolean(ds.esDropset || (ds.drops && ds.drops.length > 0)),
            drops: ds.drops || [],
            carga:
              detJson.carga ||
              (ds.placasD ? { tipo: 'placas', placas: parseInt(ds.placasD, 10) } : undefined),
            cargaI:
              detJson.cargaI ||
              (ds.placasI ? { tipo: 'placas', placas: parseInt(ds.placasI, 10) } : undefined),
          };
        });

        return {
          fechaFormateada: fechaReg || 'Previo',
          series: seriesPrevias,
        };
      }
    }

    return null;
  } catch (err) {
    console.warn('Error obteniendo historial previo de ejercicio:', err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Historial completo por ejercicio (Previa / evolución)
// ─────────────────────────────────────────────────────────────────────────────

type DropHistorialEjercicio = {
  orden: number;
  kg: number;
  reps: number;
  rir: number | null;
};

export type SerieHistorialEjercicio = {
  setNum: number;
  pesoD: number;
  placasD: number;
  repsD: number;
  pesoI: number;
  placasI: number;
  repsI: number;
  rir: number | null;
  nota: string;
  completado: boolean;
  repsParciales: number;
  esDropset: boolean;
  drops: DropHistorialEjercicio[];
  volumenKg: number;
  e1RM: number;
  volumenPlacas: number;
  e1RMPlacas: number;
  carga?: CargaSerie | null;
  cargaI?: CargaSerie | null;
  tipo?: TipoSerieRegistro;
  estado?: 'normal' | 'fallo' | 'no_hecha';
  repsMin?: number | null;
  repsMax?: number | null;
  esCardio?: boolean;
  tiempoCardio?: string;
  tiempoMin: number;
  velocidad: number;
  distancia: number;
  ritmo?: string;
  nivelCardio: number;
  intensidad?: string;
  intensidadNivel: number;
  cargaCardio: number;
  modoTiempo?: ModoTiempoCardio;
  modoMetricaCardio?: ModoMetricaCardio;
};

export type SesionHistorialEjercicio = {
  /** id de la fila en ejercicios_registro */
  id: string;
  registroId: string;
  fecha: string;
  creadoEn: string;
  rutinaNombre: string | null;
  planNombre: string | null;
  esUnilateral: boolean;
  esCardio: boolean;
  series: SerieHistorialEjercicio[];
  seriesCompletadas: number;
  mejorPeso: number;
  repsMejorPeso: number;
  mejorE1RM: number;
  mejorPlacas: number;
  repsMejorPlacas: number;
  mejorE1RMPlacas: number;
  volumenPlacas: number;
  usaPlacas: boolean;
  mejorReps: number;
  totalReps: number;
  volumenKg: number;
  tiempoTotalMin: number;
  mejorTiempoSplitMin: number;
  velocidadMedia: number;
  velocidadMax: number;
  distanciaTotalKm: number;
  nivelMedio: number;
  intensidadMedia: number;
  intensidadMaxLabel: string;
  cargaCardio: number;
  notaEjercicio: string;
  notaSesion: string;
  origenSesion?: 'rutina' | 'solo_hoy';
  ordenSesion?: number;
};

type RelacionNombre = { nombre?: string | null } | { nombre?: string | null }[] | null;

type RelacionRegistro = {
  id: string;
  fecha: string;
  completado: boolean;
  notas?: string | null;
  rutina_nombre?: string | null;
  plan_nombre?: string | null;
  rutinas?: RelacionNombre;
  planes_entrenamiento?: RelacionNombre;
};

type FilaHistorialEjercicio = {
  id: string;
  nombre: string;
  series?: number | null;
  repeticiones?: number | null;
  peso?: number | null;
  completado?: boolean | null;
  ejercicio_nombre?: string | null;
  detalles_json?: string | null;
  creado_en?: string | null;
  registros_entrenamiento?: RelacionRegistro | RelacionRegistro[] | null;
};

const SELECT_HISTORIAL_EJERCICIO = `
  id,
  nombre,
  series,
  repeticiones,
  peso,
  completado,
  ejercicio_nombre,
  detalles_json,
  creado_en,
  registros_entrenamiento!inner(
    id,
    fecha,
    completado,
    notas,
    rutina_nombre,
    plan_nombre,
    rutinas(nombre),
    planes_entrenamiento(nombre)
  )
`;

// Algunas instalaciones antiguas aún no tienen esta columna opcional.
const SELECT_HISTORIAL_EJERCICIO_SIN_DETALLES = SELECT_HISTORIAL_EJERCICIO.replace(
  /^\s*detalles_json,\s*$/m,
  ''
);

function faltaColumnaDetallesJson(error: { code?: string; message?: string } | null): boolean {
  if (!error || !/detalles_json/i.test(error.message || '')) return false;
  return error.code === '42703' || error.code === 'PGRST204' || /does not exist|not find|schema cache/i.test(error.message || '');
}

function nombreDeRelacion(valor: RelacionNombre | undefined): string | null {
  if (!valor) return null;
  const item = Array.isArray(valor) ? valor[0] : valor;
  return item?.nombre?.trim() || null;
}

function obtenerRegistroDeFila(
  fila: FilaHistorialEjercicio
): RelacionRegistro | null {
  const valor = fila.registros_entrenamiento;
  if (!valor) return null;
  return Array.isArray(valor) ? valor[0] ?? null : valor;
}

/**
 * Normaliza nombres para agrupar variantes habituales del mismo ejercicio:
 * mayúsculas, tildes, puntuación y plurales simples (Dominada / Dominadas,
 * Elevación lateral / Elevaciones laterales).
 */
function sinAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizarNombreEjercicio(nombre?: string | null): string {
  return sinAcentos(nombre || '')
    .toLowerCase()
    .replace(/[.,;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((palabra) => {
      if (palabra.length > 4 && palabra.endsWith('es')) {
        return palabra.slice(0, -2);
      }
      if (
        palabra.length > 3 &&
        palabra.endsWith('s') &&
        !palabra.endsWith('ss')
      ) {
        return palabra.slice(0, -1);
      }
      return palabra;
    })
    .join(' ');
}

function numero(valor: string | number | null | undefined): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function numeroOpcional(
  valor: string | number | null | undefined
): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** 1RM estimado con la fórmula de Epley. */
function calcularE1RM(kg: number, reps: number): number {
  if (kg <= 0 || reps <= 0) return 0;
  return kg * (1 + reps / 30);
}

function construirSeriesHistorial(
  fila: FilaHistorialEjercicio,
  esUnilateral: boolean,
  esCardioEjercicio: boolean,
  detalles: ReturnType<typeof parsearEjercicioInfo>['detallesSets']
): SerieHistorialEjercicio[] {
  let cargas: {
    carga?: CargaSerie | null;
    cargaI?: CargaSerie | null;
    estado?: 'normal' | 'fallo' | 'no_hecha';
    tipo?: TipoSerieRegistro;
    repsMin?: number | null;
    repsMax?: number | null;
    esCardio?: boolean;
    tiempo?: string | null;
    tiempoMin?: number | null;
    velocidad?: string | number | null;
    distancia?: string | number | null;
    ritmo?: string | null;
    nivelCardio?: string | number | null;
    intensidad?: string | null;
    modoTiempo?: ModoTiempoCardio;
    modoMetricaCardio?: ModoMetricaCardio;
  }[] = [];
  try { cargas = JSON.parse(fila.detalles_json || '[]'); } catch { cargas = []; }
  if (detalles.length === 0) {
    const cardioJsonSeries = cargas
      .map((detJson, index): SerieHistorialEjercicio | null => {
        if (!esCardioEjercicio && !detJson?.esCardio) return null;
        const tiempoTexto = detJson.tiempo ? String(detJson.tiempo) : '';
        const tiempoMin = detJson.tiempoMin != null ? Number(detJson.tiempoMin) || 0 : parsearTiempoAMinutos(tiempoTexto);
        const { velocidad: vel, distancia: dist } = resolverMedidasCardio({
          tiempoMin,
          velocidad: parsearNumeroCardio(detJson.velocidad),
          distancia: parsearNumeroCardio(detJson.distancia),
          ritmo: detJson.ritmo || '',
        });
        const nivel = parsearNumeroCardio(detJson.nivelCardio);
        const intensidadStr = detJson.intensidad ? String(detJson.intensidad) : '';
        const intensidadNivel = intensidadANivelNumerico(intensidadStr);
        if (tiempoMin <= 0 && vel <= 0 && dist <= 0 && nivel <= 0 && intensidadNivel <= 0) return null;
        const estado = detJson.estado || 'normal';
        const esNoHecha = estado === 'no_hecha';
        return {
          setNum: index + 1,
          pesoD: 0,
          placasD: 0,
          repsD: 0,
          pesoI: 0,
          placasI: 0,
          repsI: 0,
          rir: null,
          nota: '',
          completado: esNoHecha ? false : Boolean(fila.completado),
          repsParciales: 0,
          esDropset: false,
          drops: [],
          volumenKg: 0,
          e1RM: 0,
          volumenPlacas: 0,
          e1RMPlacas: 0,
          carga: null,
          cargaI: null,
          tipo: detJson.tipo || 'normal',
          estado,
          esCardio: true,
          tiempoCardio: tiempoTexto,
          tiempoMin: esNoHecha ? 0 : tiempoMin,
          velocidad: esNoHecha ? 0 : vel,
          distancia: esNoHecha ? 0 : dist,
          ritmo: detJson.ritmo || '',
          nivelCardio: esNoHecha ? 0 : nivel,
          intensidad: intensidadStr,
          intensidadNivel: esNoHecha ? 0 : intensidadNivel,
          cargaCardio: esNoHecha ? 0 : calcularCargaCardioSplit(tiempoMin, intensidadStr),
          modoTiempo: detJson.modoTiempo,
          modoMetricaCardio: detJson.modoMetricaCardio,
        };
      })
      .filter((s): s is SerieHistorialEjercicio => Boolean(s));
    if (cardioJsonSeries.length > 0) return cardioJsonSeries;

    const peso = numero(fila.peso);
    const reps = numero(fila.repeticiones);
    const carga0 = cargas[0]?.carga || null;
    const cargaI0 = cargas[0]?.cargaI || null;
    const placasD0 =
      carga0?.tipo === 'placas' ? Math.max(0, Math.floor(numero(carga0.placas))) : 0;
    const placasI0 =
      esUnilateral && cargaI0?.tipo === 'placas'
        ? Math.max(0, Math.floor(numero(cargaI0.placas)))
        : esUnilateral && !cargaI0
        ? placasD0
        : 0;
    if (peso <= 0 && reps <= 0 && placasD0 <= 0 && placasI0 <= 0) return [];

    return [
      {
        setNum: 1,
        pesoD: peso,
        placasD: placasD0,
        repsD: reps,
        pesoI: 0,
        placasI: placasI0,
        repsI: 0,
        rir: null,
        nota: '',
        completado: Boolean(fila.completado),
        repsParciales: 0,
        esDropset: false,
        drops: [],
        volumenKg: peso * reps,
        e1RM: calcularE1RM(peso, reps),
        volumenPlacas: placasD0 * reps + placasI0 * 0,
        e1RMPlacas: Math.max(
          calcularE1RM(placasD0, reps),
          calcularE1RM(placasI0, 0)
        ),
        carga: carga0,
        cargaI: cargaI0,
        esCardio: false,
        tiempoMin: 0,
        velocidad: 0,
        distancia: 0,
        nivelCardio: 0,
        intensidadNivel: 0,
        cargaCardio: 0,
      },
    ];
  }

  return detalles.map((detalle, index) => {
    const detJson = cargas[index] || {};
    const esCardioSet = Boolean(esCardioEjercicio || detJson.esCardio || detalle.esCardio);
    const estado = detJson.estado || detalle.estado || (detJson.tipo === 'fallo' ? 'fallo' : 'normal');
    const tipo = detJson.tipo || detalle.tipo || 'normal';
    const esNoHecha = estado === 'no_hecha';

    if (esCardioSet) {
      const tiempoTexto = detJson.tiempo ? String(detJson.tiempo) : detalle.tiempoCardio || '';
      const tiempoMinRaw =
        detJson.tiempoMin != null
          ? numero(detJson.tiempoMin)
          : parsearTiempoAMinutos(tiempoTexto);
      const { velocidad: velocidadRaw, distancia: distanciaRaw } = resolverMedidasCardio({
        tiempoMin: tiempoMinRaw,
        velocidad: parsearNumeroCardio(detJson.velocidad ?? detalle.velocidad),
        distancia: parsearNumeroCardio(detJson.distancia ?? detalle.distancia),
        ritmo: detJson.ritmo || detalle.ritmo || '',
      });
      const nivelRaw = parsearNumeroCardio(detJson.nivelCardio ?? detalle.nivelCardio);
      const intensidadStr = detJson.intensidad ? String(detJson.intensidad) : detalle.intensidad || '';
      const intensidadNivelRaw = intensidadANivelNumerico(intensidadStr);

      return {
        setNum: detalle.setNum || index + 1,
        pesoD: 0,
        placasD: 0,
        repsD: 0,
        pesoI: 0,
        placasI: 0,
        repsI: 0,
        rir: null,
        nota: detalle.nota || '',
        completado: esNoHecha ? false : Boolean(detalle.completado),
        repsParciales: 0,
        esDropset: false,
        drops: [],
        volumenKg: 0,
        e1RM: 0,
        volumenPlacas: 0,
        e1RMPlacas: 0,
        carga: null,
        cargaI: null,
        tipo,
        estado,
        repsMin: null,
        repsMax: null,
        esCardio: true,
        tiempoCardio: tiempoTexto,
        tiempoMin: esNoHecha ? 0 : tiempoMinRaw,
        velocidad: esNoHecha ? 0 : velocidadRaw,
        distancia: esNoHecha ? 0 : distanciaRaw,
        ritmo: detJson.ritmo || detalle.ritmo || '',
        nivelCardio: esNoHecha ? 0 : nivelRaw,
        intensidad: intensidadStr,
        intensidadNivel: esNoHecha ? 0 : intensidadNivelRaw,
        cargaCardio: esNoHecha ? 0 : calcularCargaCardioSplit(tiempoMinRaw, intensidadStr),
        modoTiempo: detJson.modoTiempo,
        modoMetricaCardio: detJson.modoMetricaCardio,
      };
    }

    let pesoD = numero(detalle.pesoD);
    let repsD = numero(detalle.repsD);

    // Compatibilidad con resúmenes antiguos que no siguieron el formato exacto.
    if (pesoD <= 0 && detalle.resumen) {
      const matchKg = detalle.resumen.match(/(\d+(?:\.\d+)?)k/);
      if (matchKg) pesoD = numero(matchKg[1]);
    }
    if (repsD <= 0 && detalle.resumen) {
      const matchReps = detalle.resumen.match(/(\d+)r/);
      if (matchReps) repsD = numero(matchReps[1]);
    }

    const pesoI = esUnilateral ? numero(detalle.pesoI) : 0;
    const repsI = esUnilateral ? numero(detalle.repsI) : 0;

    let carga = cargas[index]?.carga || null;
    let cargaI = cargas[index]?.cargaI || null;
    const placasD =
      carga?.tipo === 'placas'
        ? Math.max(0, Math.floor(numero(carga.placas)))
        : detalle.placasD
        ? Math.max(0, Math.floor(numero(detalle.placasD)))
        : 0;
    if (!carga && placasD > 0) {
      carga = { tipo: 'placas', placas: placasD };
    }
    const placasI = esUnilateral
      ? cargaI?.tipo === 'placas'
        ? Math.max(0, Math.floor(numero(cargaI.placas)))
        : detalle.placasI
        ? Math.max(0, Math.floor(numero(detalle.placasI)))
        : cargaI
        ? 0
        : placasD
      : 0;
    if (esUnilateral && !cargaI && placasI > 0 && carga?.tipo === 'placas') {
      cargaI = { tipo: 'placas', placas: placasI };
    }

    const drops: DropHistorialEjercicio[] = (detalle.drops || []).map(
      (drop, dropIndex) => ({
        orden: drop.orden || dropIndex + 1,
        kg: numero(drop.kg),
        reps: numero(drop.reps),
        rir: numeroOpcional(drop.rir),
      })
    );

    const volumenD = pesoD * repsD;
    const volumenI = pesoI * repsI;
    const volumenDrops = drops.reduce(
      (total, drop) => total + drop.kg * drop.reps,
      0
    );

    const repsMin = cargas[index]?.repsMin ?? detalle.repsMin ?? null;
    const repsMax = cargas[index]?.repsMax ?? detalle.repsMax ?? null;

    return {
      setNum: detalle.setNum || index + 1,
      pesoD,
      placasD,
      repsD,
      pesoI,
      placasI,
      repsI,
      rir: numeroOpcional(detalle.rir),
      nota: detalle.nota || '',
      completado: esNoHecha ? false : Boolean(detalle.completado),
      repsParciales: detalle.repsParciales || 0,
      esDropset: Boolean(detalle.esDropset || drops.length > 0),
      drops,
      volumenKg: esNoHecha ? 0 : volumenD + volumenI + volumenDrops,
      e1RM: esNoHecha ? 0 : Math.max(
        calcularE1RM(pesoD, repsD),
        calcularE1RM(pesoI, repsI)
      ),
      volumenPlacas: esNoHecha ? 0 : placasD * repsD + (esUnilateral ? placasI * repsI : 0),
      e1RMPlacas: esNoHecha
        ? 0
        : Math.max(
            calcularE1RM(placasD, repsD),
            calcularE1RM(placasI, repsI)
          ),
      carga,
      cargaI,
      tipo,
      estado,
      repsMin,
      repsMax,
      esCardio: false,
      tiempoMin: 0,
      velocidad: 0,
      distancia: 0,
      nivelCardio: 0,
      intensidadNivel: 0,
      cargaCardio: 0,
    };
  });
}

function construirSesionHistorial(
  fila: FilaHistorialEjercicio,
  notaEjercicio: string
): SesionHistorialEjercicio | null {
  const registro = obtenerRegistroDeFila(fila);
  if (!registro?.fecha) return null;

  const parsed = parsearEjercicioInfo({
    nombre: fila.nombre,
    series: fila.series,
    repeticiones: fila.repeticiones,
    peso: fila.peso,
    completado: Boolean(fila.completado),
    detalles_json: fila.detalles_json,
  });
  let metadatosSesion: { origenSesion?: 'rutina' | 'solo_hoy'; ordenSesion?: number } = {};
  let esCardioJson = false;
  try {
    const detalles = JSON.parse(fila.detalles_json || '[]');
    metadatosSesion = { origenSesion: detalles[0]?.origenSesion, ordenSesion: Number(detalles[0]?.ordenSesion) || undefined };
    esCardioJson = Array.isArray(detalles) && detalles.some((d: any) => Boolean(d?.esCardio));
  } catch { /* Compatible con filas antiguas sin detalles JSON. */ }

  const esCardio = parsed.esCardio || esCardioJson;
  const series = construirSeriesHistorial(
    fila,
    parsed.esUnilateral,
    esCardio,
    parsed.detallesSets
  );
  if (series.length === 0) return null;

  const tieneDatos = series.some(
    (serie) =>
      serie.pesoD > 0 ||
      serie.placasD > 0 ||
      serie.repsD > 0 ||
      serie.pesoI > 0 ||
      serie.placasI > 0 ||
      serie.repsI > 0 ||
      serie.tiempoMin > 0 ||
      serie.velocidad > 0 ||
      serie.distancia > 0 ||
      serie.nivelCardio > 0 ||
      serie.intensidadNivel > 0 ||
      Boolean(serie.nota) ||
      serie.estado === 'fallo' ||
      serie.estado === 'no_hecha' ||
      Boolean(serie.repsMin)
  );
  if (!tieneDatos && !notaEjercicio) return null;

  const seriesCompletadas = series.filter(
    (serie) => serie.completado && serie.estado !== 'no_hecha'
  ).length;

  // Las filas de ejercicios que se saltaron en una sesión completada conservan
  // la prescripción (peso/reps de la rutina) pero ninguna serie con ✓. No son
  // historial real, así que se descartan.
  if (!fila.completado && seriesCompletadas === 0) return null;

  let mejorPeso = 0;
  let repsMejorPeso = 0;
  let mejorE1RM = 0;
  let mejorPlacas = 0;
  let repsMejorPlacas = 0;
  let mejorE1RMPlacas = 0;
  let volumenPlacas = 0;
  let usaPlacas = false;
  let mejorReps = 0;
  let totalReps = 0;
  let volumenKg = 0;

  let tiempoTotalMin = 0;
  let mejorTiempoSplitMin = 0;
  let sumaVelocidadPonderada = 0;
  let pesoTiempoVel = 0;
  let sumaVelocidadSimple = 0;
  let conteoVel = 0;
  let velocidadMax = 0;
  let distanciaTotalKm = 0;
  let sumaNivel = 0;
  let conteoNivel = 0;
  let sumaIntensidadPonderada = 0;
  let pesoTiempoInt = 0;
  let sumaIntensidadSimple = 0;
  let conteoInt = 0;
  let mejorNivelIntensidad = 0;
  let intensidadMaxLabel = '';
  let cargaCardio = 0;

  for (const serie of series) {
    if (serie.estado === 'no_hecha') continue;
    if (esCardio || serie.esCardio) {
      if (!serie.completado) continue;
      tiempoTotalMin += serie.tiempoMin;
      mejorTiempoSplitMin = Math.max(mejorTiempoSplitMin, serie.tiempoMin);
      distanciaTotalKm += serie.distancia;
      cargaCardio += serie.cargaCardio;
      if (serie.velocidad > 0) {
        velocidadMax = Math.max(velocidadMax, serie.velocidad);
        sumaVelocidadSimple += serie.velocidad;
        conteoVel++;
        if (serie.tiempoMin > 0) {
          sumaVelocidadPonderada += serie.velocidad * serie.tiempoMin;
          pesoTiempoVel += serie.tiempoMin;
        }
      }
      if (serie.nivelCardio > 0) {
        sumaNivel += serie.nivelCardio;
        conteoNivel++;
      }
      if (serie.intensidadNivel > 0) {
        sumaIntensidadSimple += serie.intensidadNivel;
        conteoInt++;
        if (serie.tiempoMin > 0) {
          sumaIntensidadPonderada += serie.intensidadNivel * serie.tiempoMin;
          pesoTiempoInt += serie.tiempoMin;
        }
        if (serie.intensidadNivel >= mejorNivelIntensidad) {
          mejorNivelIntensidad = serie.intensidadNivel;
          intensidadMaxLabel = formatearIntensidadCardio(serie.intensidad, true);
        }
      }
      continue;
    }

    volumenKg += serie.volumenKg;
    mejorE1RM = Math.max(mejorE1RM, serie.e1RM);
    volumenPlacas += serie.volumenPlacas;
    mejorE1RMPlacas = Math.max(mejorE1RMPlacas, serie.e1RMPlacas);
    if (
      serie.carga?.tipo === 'placas' ||
      serie.cargaI?.tipo === 'placas' ||
      serie.placasD > 0 ||
      serie.placasI > 0
    ) {
      usaPlacas = true;
    }
    mejorReps = Math.max(mejorReps, serie.repsD, serie.repsI);
    totalReps +=
      serie.repsD +
      (parsed.esUnilateral ? serie.repsI : 0) +
      serie.drops.reduce((total, drop) => total + drop.reps, 0);

    const lados = [
      { peso: serie.pesoD, reps: serie.repsD },
      ...(parsed.esUnilateral
        ? [{ peso: serie.pesoI, reps: serie.repsI }]
        : []),
    ];

    for (const lado of lados) {
      if (
        lado.peso > mejorPeso ||
        (lado.peso === mejorPeso && lado.reps > repsMejorPeso)
      ) {
        mejorPeso = lado.peso;
        repsMejorPeso = lado.reps;
      }
    }

    const ladosPlacas = [
      { placas: serie.placasD, reps: serie.repsD },
      ...(parsed.esUnilateral
        ? [{ placas: serie.placasI, reps: serie.repsI }]
        : []),
    ];

    for (const lado of ladosPlacas) {
      if (
        lado.placas > mejorPlacas ||
        (lado.placas === mejorPlacas && lado.reps > repsMejorPlacas)
      ) {
        mejorPlacas = lado.placas;
        repsMejorPlacas = lado.reps;
      }
    }
  }

  const velocidadMedia =
    pesoTiempoVel > 0
      ? Math.round((sumaVelocidadPonderada / pesoTiempoVel) * 10) / 10
      : conteoVel > 0
      ? Math.round((sumaVelocidadSimple / conteoVel) * 10) / 10
      : 0;
  const intensidadMedia =
    pesoTiempoInt > 0
      ? Math.round((sumaIntensidadPonderada / pesoTiempoInt) * 10) / 10
      : conteoInt > 0
      ? Math.round((sumaIntensidadSimple / conteoInt) * 10) / 10
      : 0;
  const nivelMedio =
    conteoNivel > 0 ? Math.round((sumaNivel / conteoNivel) * 10) / 10 : 0;

  return {
    id: fila.id,
    registroId: registro.id,
    fecha: registro.fecha,
    creadoEn: fila.creado_en || '',
    rutinaNombre:
      registro.rutina_nombre?.trim() ||
      nombreDeRelacion(registro.rutinas) ||
      null,
    planNombre:
      registro.plan_nombre?.trim() ||
      nombreDeRelacion(registro.planes_entrenamiento) ||
      null,
    esUnilateral: parsed.esUnilateral,
    esCardio,
    series,
    seriesCompletadas,
    mejorPeso,
    repsMejorPeso,
    mejorE1RM,
    mejorPlacas,
    repsMejorPlacas,
    mejorE1RMPlacas,
    volumenPlacas,
    usaPlacas,
    mejorReps,
    totalReps,
    volumenKg,
    tiempoTotalMin: Math.round(tiempoTotalMin * 100) / 100,
    mejorTiempoSplitMin: Math.round(mejorTiempoSplitMin * 100) / 100,
    velocidadMedia,
    velocidadMax: Math.round(velocidadMax * 10) / 10,
    distanciaTotalKm: Math.round(distanciaTotalKm * 100) / 100,
    nivelMedio,
    intensidadMedia,
    intensidadMaxLabel,
    cargaCardio: Math.round(cargaCardio * 10) / 10,
    notaEjercicio: notaEjercicio.trim(),
    notaSesion: parsearNotasSesion(registro.notas).nota,
    ...metadatosSesion,
  };
}

async function obtenerNotasHistorial(
  registroIds: string[],
  nombreEjercicio: string
): Promise<Map<string, string>> {
  const notas = new Map<string, string>();
  const objetivo = normalizarNombreEjercicio(nombreEjercicio);
  const usuarioId = await getUsuarioId();

  for (let i = 0; i < registroIds.length; i += 100) {
    const lote = registroIds.slice(i, i + 100);
    const { data, error } = await filtrarPorPropietario(
      supabase
        .from('ejercicios_registro')
        .select('registro_id, nombre, ejercicio_nombre')
        .in('registro_id', lote),
      usuarioId
    ).like('nombre', `${PREFIJO_NOTA_EJERCICIO}%`);

    if (error) {
      console.warn('Error obteniendo notas del historial:', error);
      continue;
    }

    for (const fila of data || []) {
      const parsed = parsearNotaEjercicio(fila);
      if (
        parsed &&
        parsed.nota &&
        normalizarNombreEjercicio(parsed.nombreEjercicio) === objetivo
      ) {
        notas.set(fila.registro_id, parsed.nota);
      }
    }
  }

  return notas;
}

/**
 * Devuelve todo el historial real de un ejercicio para la Previa:
 * sesiones finalizadas, series, fechas, contexto de rutina/plan y notas.
 */
export async function obtenerHistorialEjercicio(
  nombreEjercicio: string,
  registroActualId?: string | null
): Promise<SesionHistorialEjercicio[]> {
  const nombreLimpio = parsearEjercicioInfo({
    nombre: nombreEjercicio,
  }).nombreLimpio;
  const objetivo = normalizarNombreEjercicio(nombreLimpio);

  if (!objetivo) return [];

  // La primera palabra sin tildes permite encontrar variantes naturales
  // (Elevación / Elevaciones, Jalón / Jalones) sin abrir demasiado el filtro.
  const primeraPalabra = sinAcentos(nombreLimpio.split(/\s+/)[0] || '');
  const usuarioId = await getUsuarioId();

  const consultarHistorial = (select: string) => Promise.all([
    filtrarPorPropietario(
      supabase
        .from('ejercicios_registro')
        .select(select)
        .eq('registros_entrenamiento.completado', true)
        .ilike('nombre', `%${nombreLimpio}%`),
      usuarioId
    ).order('creado_en', { ascending: false }),
    filtrarPorPropietario(
      supabase
        .from('ejercicios_registro')
        .select(select)
        .eq('registros_entrenamiento.completado', true)
        .eq('ejercicio_nombre', nombreLimpio),
      usuarioId
    ).order('creado_en', { ascending: false }),
    primeraPalabra.length >= 3
      ? filtrarPorPropietario(
          supabase
            .from('ejercicios_registro')
            .select(select)
            .eq('registros_entrenamiento.completado', true)
            .ilike('nombre', `%${primeraPalabra}%`),
          usuarioId
        ).order('creado_en', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  let resultados = await consultarHistorial(SELECT_HISTORIAL_EJERCICIO);
  if (resultados.some((resultado) => faltaColumnaDetallesJson(resultado.error))) {
    // Conserva la previa para bases que todavía almacenan solo kg/reps.
    resultados = await consultarHistorial(SELECT_HISTORIAL_EJERCICIO_SIN_DETALLES);
  }
  const [porNombre, porCampo, porPalabra] = resultados;

  if (porNombre.error && porCampo.error && porPalabra.error) {
    throw new Error(
      porNombre.error.message ||
        porCampo.error.message ||
        porPalabra.error.message ||
        'Error de conexión'
    );
  }

  if (porNombre.error) {
    console.warn('Error en historial por nombre:', porNombre.error);
  }
  if (porCampo.error) {
    console.warn('Error en historial por ejercicio_nombre:', porCampo.error);
  }
  if (porPalabra.error) {
    console.warn('Error en historial por palabra clave:', porPalabra.error);
  }

  const filas = [
    ...((porNombre.data || []) as unknown as FilaHistorialEjercicio[]),
    ...((porCampo.data || []) as unknown as FilaHistorialEjercicio[]),
    ...((porPalabra.data || []) as unknown as FilaHistorialEjercicio[]),
  ];

  const filasUnicas = new Map<string, FilaHistorialEjercicio>();

  for (const fila of filas) {
    if (!fila?.id || !fila.nombre) continue;
    if (fila.nombre.startsWith('📌')) continue;

    const registro = obtenerRegistroDeFila(fila);
    if (!registro || registro.id === registroActualId) continue;
    if (!registro.completado) continue;

    const parsed = parsearEjercicioInfo({
      nombre: fila.nombre,
      detalles_json: fila.detalles_json,
    });
    if (normalizarNombreEjercicio(parsed.nombreLimpio) !== objetivo) continue;

    filasUnicas.set(fila.id, fila);
  }

  if (filasUnicas.size === 0) return [];

  const registroIds = Array.from(
    new Set(
      Array.from(filasUnicas.values())
        .map((fila) => obtenerRegistroDeFila(fila)?.id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const notasPorRegistro = await obtenerNotasHistorial(
    registroIds,
    nombreLimpio
  );

  const sesiones = Array.from(filasUnicas.values())
    .map((fila) => {
      const registro = obtenerRegistroDeFila(fila);
      const nota = registro
        ? notasPorRegistro.get(registro.id) || ''
        : '';
      return construirSesionHistorial(fila, nota);
    })
    .filter((sesion): sesion is SesionHistorialEjercicio => Boolean(sesion));

  return sesiones.sort((a, b) => {
    const porFecha = b.fecha.localeCompare(a.fecha);
    if (porFecha !== 0) return porFecha;
    return b.creadoEn.localeCompare(a.creadoEn);
  });
}

