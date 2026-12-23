import { supabase } from '../biblioteca/supabase';
import { Registro, Rutina } from '../tipos';
import {
  escribirLocal,
  guardarCacheLocal,
  leerLocal,
  listarSufijosLocales,
  obtenerCacheLocal,
} from '../utilidades/almacenamientoLocal';
import { filtrarPorPropietario, obtenerUsuarioIdActual } from '../utilidades/usuario';
import { parsearEjercicioInfo } from '../utilidades/ejercicios';
import {
  BorradorSesion,
  EjercicioStateDraft,
  SerieEjecucionDraft,
  emitirCambioSesionActiva,
} from '../utilidades/sesionActiva';
import { emitirCambioDatos } from '../utilidades/sincronizacion';

export type EjercicioNuevo = {
  nombre: string;
  series: number | null;
  repeticiones: number | null;
  peso: number | null;
  repsMin?: number | null;
  repsMax?: number | null;
  detalles_json?: string | null;
};

/** Configuración que hereda un ejercicio al reemplazar a otro en la rutina. */
type HerenciaEjercicioRutina = {
  series: number | null;
  repeticiones: number | null;
  peso: number | null;
};

/** Normaliza nombres con tags [U], detalles entre paréntesis o texto de sustitución. */
function normalizarNombreEjercicio(nombre: string): string {
  return parsearEjercicioInfo({ nombre }).nombreLimpio.trim().toLowerCase();
}

/** Obtiene el usuario_id del usuario autenticado, o null si no hay sesión. */
const getUsuarioId = obtenerUsuarioIdActual;

export async function listarRutinas(): Promise<Rutina[]> {
  try {
    const usuarioId = await getUsuarioId();
    const query = filtrarPorPropietario(
      supabase
        .from('rutinas')
        .select('*, ejercicios_rutina(*), planes_entrenamiento(*)'),
      usuarioId
    )
      .order('orden_en_plan', { ascending: true })
      .order('dia_sugerido', { ascending: true })
      .order('creado_en', { ascending: false });

    const { data, error } = await query;

    if (error) throw error;

    const res = (data ?? []).map((r: any) => ({
      ...r,
      ejercicios_rutina: [...(r.ejercicios_rutina || [])].sort((a: any, b: any) => a.orden - b.orden),
    }));

    // Preservar cualquier rutina local creada offline para que no desaparezca
    const cacheLocal = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    const rutinasLocales = cacheLocal.filter((r) => r.id.startsWith('local_'));

    const map = new Map<string, Rutina>();
    [...rutinasLocales, ...res].forEach((r) => map.set(r.id, r));
    const combinadas = Array.from(map.values());

    await guardarCacheLocal('rutinas', combinadas);
    return combinadas;
  } catch {
    console.warn('Sin conexión a Supabase, cargando caché local de rutinas...');
    const cache = await obtenerCacheLocal<Rutina[]>('rutinas');
    return cache || [];
  }
}

export async function crearRutina(
  nombre: string,
  ejercicios: EjercicioNuevo[],
  planId?: string | null,
  diaSugerido?: number | null
): Promise<Rutina | null> {
  try {
    const usuarioId = await getUsuarioId();

    const insertData: any = { nombre };
    if (planId !== undefined) insertData.plan_id = planId;
    if (diaSugerido !== undefined) insertData.dia_sugerido = diaSugerido;
    if (usuarioId) insertData.usuario_id = usuarioId;

    const { data: rutina, error } = await supabase
      .from('rutinas')
      .insert(insertData)
      .select('*, planes_entrenamiento(*)')
      .single();


    if (error) {
      throw new Error(`Error Supabase al crear rutina: ${error.message} (Código: ${error.code})`);
    }
    if (!rutina) throw new Error('No se recibió respuesta de Supabase al crear la rutina.');

    let ejerciciosCreados: any[] = [];
    if (ejercicios.length > 0) {
      const filas = ejercicios.map((e, i) => {
        const fila: any = {
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repsMin ?? e.repeticiones,
          peso: e.peso,
          detalles_json: e.detalles_json || null,
          rutina_id: rutina.id,
          orden: i,
        };
        if (usuarioId) fila.usuario_id = usuarioId;
        return fila;
      });

      const { data: ejsData, error: ejsError } = await supabase
        .from('ejercicios_rutina')
        .insert(filas)
        .select();

      if (ejsError) {
        // La rutina recién creada aún no tiene un resultado válido.
        try {
          const { error: errorRollback } = await supabase.from('rutinas').delete().eq('id', rutina.id);
          if (errorRollback) console.warn('No se pudo revertir la rutina incompleta:', errorRollback.message);
        } catch {
          console.warn('No se pudo confirmar la reversión de la rutina incompleta.');
        }
        throw new Error(`Error Supabase al insertar ejercicios: ${ejsError.message} (Código: ${ejsError.code})`);
      }
      ejerciciosCreados = ejsData ?? [];
    }

    const rutinaCompleta: Rutina = {
      ...rutina,
      ejercicios_rutina: ejerciciosCreados.sort((a, b) => a.orden - b.orden),
    };

    const rutinasExistentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    await guardarCacheLocal('rutinas', [rutinaCompleta, ...rutinasExistentes]);
    emitirCambioDatos();

    return rutinaCompleta;
  } catch (err: any) {
    console.warn('Error creando rutina:', err?.message ?? err);
    throw err;
  }
}

export async function eliminarRutina(id: string): Promise<void> {
  // IDs locales (modo offline) → solo limpiar caché
  if (id.startsWith('local_')) {
    const cache = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    await guardarCacheLocal('rutinas', cache.filter((r) => r.id !== id));
    return;
  }

  // 1. Verificar que la rutina existe antes de borrar
  const { data: existe, error: errCheck } = await supabase
    .from('rutinas')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (errCheck) {
    throw new Error(`Error verificando rutina: ${errCheck.message} (Código: ${errCheck.code})`);
  }
  if (!existe) {
    // Ya no existe en Supabase, limpiar caché local y salir
    const cache = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    await guardarCacheLocal('rutinas', cache.filter((r) => r.id !== id));
    return;
  }

  // 2. Desvincular registros_entrenamiento (ON DELETE SET NULL lo hace automáticamente si el script SQL se corrió)
  const { error: errUpdate } = await supabase
    .from('registros_entrenamiento')
    .update({ rutina_id: null })
    .eq('rutina_id', id);

  if (errUpdate) {
    throw new Error(`Error desvinculando registros del día: ${errUpdate.message} (Código: ${errUpdate.code})`);
  }

  // 3. Borrar ejercicios_rutina (ON DELETE CASCADE lo hace automáticamente si el script SQL se corrió)
  const { error: errDelEjs } = await supabase
    .from('ejercicios_rutina')
    .delete()
    .eq('rutina_id', id);

  if (errDelEjs) {
    throw new Error(`Error eliminando ejercicios de rutina: ${errDelEjs.message} (Código: ${errDelEjs.code})`);
  }

  // 4. Borrar la rutina — con RETURNING verifica que realmente se eliminó
  const { data: eliminada, error } = await supabase
    .from('rutinas')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(
      `No se pudo eliminar la rutina de Supabase: ${error.message} (Código: ${error.code})`
    );
  }

  if (!eliminada) {
    throw new Error(
      `La rutina no fue eliminada. Verifica los permisos RLS y GRANT en Supabase (id: ${id})`
    );
  }

  // 5. Limpiar caché local
  const cache = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
  await guardarCacheLocal('rutinas', cache.filter((r) => r.id !== id));
  emitirCambioDatos();
}


/**
 * Sincroniza de manera automática e instantánea cualquier cambio de ejercicios u orden
 * de una rutina con:
 * 1. Todos los registros programados incompletos de esa rutina en el calendario (ejercicios_registro).
 * 2. Cualquier borrador de sesión activa en curso (ejerciciosState), preservando las series completadas.
 * 3. Los cachés locales de registros de entrenamiento en AsyncStorage.
 * 4. Notifica a toda la aplicación para recarga inmediata en 0 ms.
 */
async function sincronizarRutinaConRegistrosYActiva(
  rutinaId: string,
  nuevoNombre: string,
  nuevosEjercicios: EjercicioNuevo[],
  registroIdExcluir?: string
): Promise<void> {
  try {
    const usuarioId = await getUsuarioId();

    // 1. En Supabase: buscar registros no completados que usen esta rutina
    let regsIncompletos: { id: string; fecha: string; rutina_id: string | null; ejercicios_registro: { id: string; nombre: string; completado: boolean }[] }[] = [];
    if (!rutinaId.startsWith('local_')) {
      try {
        const { data, error } = await filtrarPorPropietario(
          supabase.from('registros_entrenamiento')
            .select('id, fecha, rutina_id, ejercicios_registro(id, nombre, completado)'),
          usuarioId
        ).eq('rutina_id', rutinaId).eq('completado', false);

        if (!error && data) {
          regsIncompletos = data.filter((reg) => reg.id !== registroIdExcluir &&
            !(reg.ejercicios_registro || []).some((e: { nombre: string; completado: boolean }) =>
              e.completado && !e.nombre.startsWith('📌')
            )
          );
        }

        const sincronizarRegistro = async (reg: typeof regsIncompletos[number]) => {
          // Conservar lo anterior hasta confirmar la inserción nueva.
          if (nuevosEjercicios.length > 0) {
            const filasEjs = nuevosEjercicios.map((e, idx) => {
              const fila: Record<string, any> = {
                registro_id: reg.id,
                nombre: e.nombre,
                series: e.series,
                repeticiones: e.repsMin ?? e.repeticiones,
                peso: e.peso,
                orden: idx,
                detalles_json:
                  e.detalles_json ||
                  JSON.stringify([
                    {
                      ordenSesion: idx + 1,
                      origenSesion: 'rutina',
                      ...(parsearEjercicioInfo(e).esUnilateral ? { esUnilateral: true } : {}),
                    },
                  ]),
                completado: false,
              };
              if (usuarioId) fila.usuario_id = usuarioId;
              return fila;
            });
            let { error: errorInsertar } = await supabase.from('ejercicios_registro').insert(filasEjs);
            if (errorInsertar && /orden/i.test(errorInsertar.message || '')) {
              const sinOrden = filasEjs.map(({ orden: _o, ...resto }) => resto);
              ({ error: errorInsertar } = await supabase.from('ejercicios_registro').insert(sinOrden));
            }
            if (errorInsertar && /detalles_json/i.test(errorInsertar.message || '')) {
              const sinDetalles = filasEjs.map(({ orden: _o, detalles_json: _d, ...resto }) => resto);
              ({ error: errorInsertar } = await supabase.from('ejercicios_registro').insert(sinDetalles));
            }
            if (errorInsertar) throw errorInsertar;
          }
          const ids = (reg.ejercicios_registro || []).filter((e) => !e.nombre.startsWith('📌')).map((e) => e.id);
          for (let i = 0; i < ids.length; i += 200) {
            const { error } = await supabase.from('ejercicios_registro').delete()
              .eq('registro_id', reg.id).eq('completado', false).in('id', ids.slice(i, i + 200));
            if (error) throw error;
          }
          const { error } = await filtrarPorPropietario(
            supabase.from('registros_entrenamiento').update({ rutina_nombre: nuevoNombre }), usuarioId
          ).eq('id', reg.id).eq('completado', false);
          if (error) throw error;
        };
        // Evita tanto una ráfaga de peticiones como una espera por registro.
        for (let i = 0; i < regsIncompletos.length; i += 4) {
          const resultados = await Promise.allSettled(regsIncompletos.slice(i, i + 4).map(sincronizarRegistro));
          resultados.forEach((resultado) => {
            if (resultado.status === 'rejected') console.warn('No se pudo sincronizar un registro:', resultado.reason);
          });
        }
      } catch (err) {
        console.warn('Error sincronizando registros de Supabase:', err);
      }
    }

    // 2. En AsyncStorage: actualizar cachés de registros locales
    try {
      const sufijos = await listarSufijosLocales();
      const regCacheKeys = sufijos.filter(
        (k) => k.startsWith('cache_registros_') || k.startsWith('registros_')
      );

      for (const k of regCacheKeys) {
        const raw = await leerLocal(k);
        if (raw) {
          let modificado = false;
          const listaRegs = JSON.parse(raw) as Registro[];
          const nuevaLista = listaRegs.map((r) => {
            if (r.rutina_id === rutinaId && !r.completado &&
              !(r.ejercicios_registro || []).some((e) => e.completado && !e.nombre.startsWith('📌'))) {
              modificado = true;
              const obs = (r.ejercicios_registro || []).filter((e) => e.nombre.startsWith('📌'));
              const nuevosEjsMapeados = nuevosEjercicios.map((ne, idx) => ({
                id: `${r.id}_ej_${idx}_${Date.now()}`,
                registro_id: r.id,
                nombre: ne.nombre,
                series: ne.series,
                repeticiones: ne.repeticiones,
                peso: ne.peso,
                orden: idx,
                detalles_json: ne.detalles_json || null,
                completado: false,
              }));
              return {
                ...r,
                rutina_nombre: nuevoNombre,
                rutinas: r.rutinas ? { ...r.rutinas, nombre: nuevoNombre } : { nombre: nuevoNombre },
                ejercicios_registro: [...nuevosEjsMapeados, ...obs],
              };
            }
            return r;
          });

          if (modificado) {
            await escribirLocal(k, JSON.stringify(nuevaLista));
          }
        }
      }
    } catch (err) {
      console.warn('Error sincronizando caché local de registros:', err);
    }

    // 3. En AsyncStorage: Sincronizar borradores de sesión en curso (rutinia_sesion_borrador_*)
    try {
      const sufijos = await listarSufijosLocales();
      const borradorKeys = sufijos.filter((k) => k.startsWith('sesion_borrador_'));

      for (const bKey of borradorKeys) {
        const rawB = await leerLocal(bKey);
        if (rawB) {
          const borrador = JSON.parse(rawB) as BorradorSesion;
          const regCoincide =
            regsIncompletos.some((r) => r.id === borrador.registroId) ||
            borrador.nombreRutina === nuevoNombre;

          if (regCoincide) {
            const prevEjStates = borrador.ejerciciosState || [];

            const nuevosStates: EjercicioStateDraft[] = nuevosEjercicios.map((ne, idx) => {
              const parsedNuevo = parsearEjercicioInfo(ne);
              const cleanNuevo = (parsedNuevo.nombreLimpio || ne.nombre).toLowerCase();

              // Buscar si ya existía en el borrador por nombre limpio para preservar series completadas
              const existente = prevEjStates.find(
                (pe) =>
                  (parsearEjercicioInfo({ nombre: pe.nombre }).nombreLimpio || pe.nombre).toLowerCase() ===
                  cleanNuevo
              );

              if (existente) {
                return {
                  ...existente,
                  nombre: parsedNuevo.nombreLimpio || ne.nombre,
                  esUnilateral: existente.esUnilateral ?? parsedNuevo.esUnilateral,
                  ordenSesion: idx + 1,
                };
              }

              // Ejercicio nuevo o intercambiado: construir series respetando el nuevo plan
              const numSeries = ne.series || parsedNuevo.detallesSets.length || 1;
              const seriesDraft: SerieEjecucionDraft[] = Array.from({ length: numSeries }, (_, sIdx) => {
                const sDetail = parsedNuevo.detallesSets[sIdx];
                return {
                  id: `${Date.now()}_${idx}_${sIdx}`,
                  peso: sDetail?.pesoD || (ne.peso ? ne.peso.toString() : ''),
                  reps: sDetail?.repsD || (ne.repeticiones ? ne.repeticiones.toString() : ''),
                  pesoI: sDetail?.pesoI || '',
                  repsI: sDetail?.repsI || '',
                  rir: sDetail?.rir || '',
                  nota: sDetail?.nota || '',
                  completado: false,
                  repsParciales: sDetail?.repsParciales || 0,
                  tieneParciales: Boolean(sDetail?.repsParciales && sDetail.repsParciales > 0),
                  esDropset: Boolean(sDetail?.esDropset),
                  drops: [],
                  estado: sDetail?.estado || 'normal',
                  tipo: sDetail?.tipo || 'normal',
                  repsMin: sDetail?.repsMin ?? (ne.repsMin ?? (ne.repeticiones || undefined)),
                  repsMax: sDetail?.repsMax ?? (ne.repsMax ?? (ne.repeticiones || undefined)),
                };
              });

              return {
                id: `draft_${Date.now()}_${idx}`,
                nombre: parsedNuevo.nombreLimpio || ne.nombre,
                esUnilateral: parsedNuevo.esUnilateral,
                series: seriesDraft,
              };
            });

            borrador.nombreRutina = nuevoNombre;
            borrador.ejerciciosState = nuevosStates;
            borrador.updatedAt = Date.now();
            await escribirLocal(bKey, JSON.stringify(borrador));
          }
        }
      }
    } catch (err) {
      console.warn('Error sincronizando borradores de sesión:', err);
    }

    // 4. Emisión reactiva para actualizar Home, Calendario y Modal de Entrenamiento al instante
    await emitirCambioSesionActiva();
    emitirCambioDatos();
  } catch (err) {
    console.warn('Error global en sincronizarRutinaConRegistrosYActiva:', err);
  }
}

export async function actualizarRutina(
  rutinaId: string,
  nombre: string,
  ejercicios: EjercicioNuevo[],
  planId?: string | null,
  diaSugerido?: number | null
): Promise<void> {
  // IDs locales (modo offline) → solo actualizar caché
  if (rutinaId.startsWith('local_')) {
    const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    await guardarCacheLocal(
      'rutinas',
      existentes.map((r) =>
        r.id === rutinaId
          ? {
              ...r,
              nombre,
              plan_id: planId !== undefined ? planId : r.plan_id,
              dia_sugerido: diaSugerido !== undefined ? diaSugerido : r.dia_sugerido,
              ejercicios_rutina: ejercicios.map((e, i) => ({
                id: `${rutinaId}_${i}`,
                rutina_id: rutinaId,
                nombre: e.nombre,
                series: e.series,
                repeticiones: e.repsMin ?? e.repeticiones,
                peso: e.peso,
                detalles_json: e.detalles_json || null,
                orden: i,
              })),
            }
          : r
      )
    );
    await sincronizarRutinaConRegistrosYActiva(rutinaId, nombre, ejercicios);
    return;
  }

  const usuarioId = await getUsuarioId();

  // Conservar los ejercicios anteriores hasta confirmar la inserción de los nuevos.
  const { data: rutinaPropia, error: errorRutina } = await filtrarPorPropietario(
    supabase.from('rutinas').select('id'), usuarioId
  ).eq('id', rutinaId).maybeSingle();
  if (errorRutina || !rutinaPropia) throw new Error('No se pudo verificar la rutina que se va a editar.');
  const { data: anteriores, error: errorAnteriores } = await supabase
    .from('ejercicios_rutina').select('id').eq('rutina_id', rutinaId);
  if (errorAnteriores) throw new Error('No se pudieron recuperar los ejercicios anteriores.');
  const filas = ejercicios.map((e, i) => ({
    nombre: e.nombre, series: e.series, repeticiones: e.repsMin ?? e.repeticiones,
    peso: e.peso, detalles_json: e.detalles_json || null,
    rutina_id: rutinaId, orden: i, ...(usuarioId ? { usuario_id: usuarioId } : {}),
  }));
  const { data: nuevos, error: errorNuevos } = filas.length
    ? await supabase.from('ejercicios_rutina').insert(filas).select('*')
    : { data: [], error: null };
  if (errorNuevos) throw new Error(`No se pudieron guardar los ejercicios nuevos: ${errorNuevos.message}. Verifica la rutina antes de repetir.`);

  // 1. Actualizar datos de rutina
  const updateData: any = { nombre };
  if (planId !== undefined) updateData.plan_id = planId;
  if (diaSugerido !== undefined) updateData.dia_sugerido = diaSugerido;

  const { error: errNombre } = await filtrarPorPropietario(
    supabase.from('rutinas').update(updateData), usuarioId
  ).eq('id', rutinaId);
  if (errNombre) {
    if (nuevos?.length) {
      await supabase.from('ejercicios_rutina').delete().in('id', nuevos.map((e) => e.id));
    }
    throw new Error(`Error actualizando rutina: ${errNombre.message}`);
  }

  // 2. Retirar únicamente las filas anteriores que se leyeron al comenzar.
  const idsAnteriores = (anteriores || []).map((e) => e.id);
  for (let i = 0; i < idsAnteriores.length; i += 200) {
    const { error } = await supabase.from('ejercicios_rutina').delete()
      .eq('rutina_id', rutinaId).in('id', idsAnteriores.slice(i, i + 200));
    if (error) throw new Error('No se pudo confirmar la actualización completa. Recarga la rutina antes de editarla.');
  }

  // 4. Actualizar caché local
  const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
  await guardarCacheLocal(
    'rutinas',
    existentes.map((r) =>
      r.id === rutinaId
        ? {
            ...r,
            nombre,
            plan_id: planId !== undefined ? planId : r.plan_id,
            dia_sugerido: diaSugerido !== undefined ? diaSugerido : r.dia_sugerido,
            ejercicios_rutina: [...(nuevos || [])].sort((a, b) => a.orden - b.orden),
          }
        : r
    )
  );

  // 5. Sincronizar automáticamente con registros programados hoy/incompletos y partidas en curso
  await sincronizarRutinaConRegistrosYActiva(rutinaId, nombre, ejercicios);
}

/** Opciones para reemplazar un ejercicio dentro de una rutina. */
export type OpcionesReemplazoRutina = {
  herencia?: HerenciaEjercicioRutina;
  /**
   * Nombre que tenía el ejercicio en la rutina antes de una sustitución
   * previa. Solo se usa cuando el nombre principal no existe en la rutina,
   * para que un cambio temporal seguido de uno permanente no se pierda.
   */
  nombreRespaldo?: string;
};

/**
 * Devuelve el nombre normalizado que existe en la lista, priorizando el
 * nombre principal sobre el de respaldo.
 */
function elegirNombreExistente(
  existentes: string[],
  principal: string,
  respaldo?: string
): string | null {
  const normalizados = existentes.map(normalizarNombreEjercicio);
  const principalNorm = normalizarNombreEjercicio(principal);
  if (normalizados.includes(principalNorm)) return principalNorm;

  if (respaldo) {
    const respaldoNorm = normalizarNombreEjercicio(respaldo);
    if (normalizados.includes(respaldoNorm)) return respaldoNorm;
  }

  return null;
}

export type ReferenciaOrdenRutina =
  | string
  | {
      id?: string;
      nombre: string;
      nombreRespaldo?: string | null;
      origenSesion?: 'rutina' | 'solo_hoy';
    };

export interface ResultadoGuardarOrden {
  /** Ejercicios de la rutina que estaban en la sesión y se reordenaron. */
  actualizados: number;
  /** Total de ejercicios que tiene la rutina en este momento. */
  total: number;
}

function reordenarFilasRutina<T extends { id?: string; nombre: string; orden?: number }>(
  filasActuales: readonly T[],
  referencias: readonly ReferenciaOrdenRutina[]
): { ordenados: T[]; actualizados: number; total: number } {
  const filasOrdenBase = [...filasActuales].sort(
    (a, b) => (a.orden ?? 0) - (b.orden ?? 0)
  );
  const total = filasOrdenBase.length;
  const usados = new Set<string>();
  const enSesion: T[] = [];

  for (const ref of referencias) {
    if (typeof ref !== 'string' && ref.origenSesion === 'solo_hoy') {
      continue;
    }

    let coincidencia: T | undefined;
    if (typeof ref === 'string') {
      coincidencia = filasOrdenBase.find((fila) => fila.id === ref && !usados.has(fila.id || ''));
    } else {
      if (ref.id) {
        coincidencia = filasOrdenBase.find(
          (fila) => fila.id === ref.id && !usados.has(fila.id || '')
        );
      }
      if (!coincidencia) {
        const principal = normalizarNombreEjercicio(ref.nombre);
        const respaldo = ref.nombreRespaldo
          ? normalizarNombreEjercicio(ref.nombreRespaldo)
          : null;
        coincidencia =
          filasOrdenBase.find(
            (fila) =>
              !usados.has(fila.id || '') &&
              normalizarNombreEjercicio(fila.nombre) === principal
          ) ||
          (respaldo
            ? filasOrdenBase.find(
                (fila) =>
                  !usados.has(fila.id || '') &&
                  normalizarNombreEjercicio(fila.nombre) === respaldo
              )
            : undefined);
      }
    }

    if (coincidencia && coincidencia.id) {
      usados.add(coincidencia.id);
      enSesion.push(coincidencia);
    }
  }

  const restantes = filasOrdenBase.filter((fila) => !usados.has(fila.id || ''));
  const ordenados = [...enSesion, ...restantes].map((fila, idx) => ({
    ...fila,
    orden: idx,
  }));

  return { ordenados, actualizados: enSesion.length, total };
}

/**
 * Guarda el orden de una sesión en la rutina de forma permanente.
 *
 * - Solo reordena los ejercicios que pertenecen a la rutina (por id o nombre normalizado).
 * - Ignora los ejercicios añadidos únicamente para esta sesión (`origenSesion === 'solo_hoy'`).
 * - Mantiene al final los ejercicios de la rutina que no estén en la sesión.
 */
export async function guardarOrdenEnRutina(
  rutinaId: string,
  referencias: readonly ReferenciaOrdenRutina[],
  registroIdExcluir?: string
): Promise<ResultadoGuardarOrden> {
  try {
    if (rutinaId.startsWith('local_')) {
      const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
      const rutina = existentes.find((r) => r.id === rutinaId);
      if (!rutina) return { actualizados: 0, total: 0 };

      const { ordenados, actualizados, total } = reordenarFilasRutina(
        rutina.ejercicios_rutina || [],
        referencias
      );

      const actualizadas = existentes.map((r) =>
        r.id === rutinaId ? { ...r, ejercicios_rutina: ordenados } : r
      );
      await guardarCacheLocal('rutinas', actualizadas);
      await sincronizarRutinaConRegistrosYActiva(
        rutinaId,
        rutina.nombre,
        ordenados.map((item) => ({
          nombre: item.nombre,
          series: item.series,
          repeticiones: item.repeticiones,
          peso: item.peso,
          detalles_json: (item as any).detalles_json || (item as any).detallesJson || null,
        })),
        registroIdExcluir
      );
      emitirCambioDatos();
      return { actualizados, total };
    }

    const { data: ejsRutina, error: errGet } = await supabase
      .from('ejercicios_rutina')
      .select('*')
      .eq('rutina_id', rutinaId);

    if (errGet) throw errGet;

    const filas = (ejsRutina || []) as any[];
    if (filas.length === 0) {
      emitirCambioDatos();
      return { actualizados: 0, total: 0 };
    }

    const { ordenados, actualizados, total } = reordenarFilasRutina(filas, referencias);

    if (actualizados > 0) {
      for (let i = 0; i < ordenados.length; i++) {
        const { error: errUpd } = await supabase
          .from('ejercicios_rutina')
          .update({ orden: ordenados[i].orden })
          .eq('id', ordenados[i].id);
        if (errUpd) throw errUpd;
      }

      const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
      const rutinaCache = existentes.find((r) => r.id === rutinaId);
      if (rutinaCache) {
        const actualizadas = existentes.map((r) =>
          r.id === rutinaId ? { ...r, ejercicios_rutina: ordenados } : r
        );
        await guardarCacheLocal('rutinas', actualizadas);
      }

      const { data: datosRutina } = await supabase
        .from('rutinas')
        .select('nombre')
        .eq('id', rutinaId)
        .maybeSingle();
      const nombreRutina = datosRutina?.nombre || rutinaCache?.nombre;
      if (nombreRutina) {
        await sincronizarRutinaConRegistrosYActiva(
          rutinaId,
          nombreRutina,
          ordenados.map((item) => ({
            nombre: item.nombre,
            series: item.series,
            repeticiones: item.repeticiones,
            peso: item.peso,
            detalles_json: item.detalles_json || null,
          })),
          registroIdExcluir
        );
      }

      emitirCambioDatos();
    }

    return { actualizados, total };
  } catch (err) {
    console.warn('Error guardando orden en rutina:', err);
    throw err;
  }
}

/**
 * Persiste la modalidad Bilateral / Unilateral de un ejercicio en la rutina base
 * para que los siguientes días de esa rutina conserven la configuración.
 */
export async function actualizarModalidadEjercicioEnRutina(
  rutinaId: string,
  nombreEjercicio: string,
  esUnilateral: boolean,
  nombreRespaldo?: string | null
): Promise<void> {
  if (!rutinaId) return;
  const formatearNombreModalidad = (nombreActual: string): string => {
    const limpio = parsearEjercicioInfo({ nombre: nombreActual }).nombreLimpio;
    return esUnilateral ? `[U] ${limpio}` : limpio;
  };

  try {
    if (!rutinaId.startsWith('local_')) {
      const { data: ejs, error } = await supabase
        .from('ejercicios_rutina')
        .select('*')
        .eq('rutina_id', rutinaId);
      if (error) throw error;

      const objetivo = elegirNombreExistente(
        (ejs || []).map((ej) => ej.nombre),
        nombreEjercicio,
        nombreRespaldo || undefined
      );
      if (objetivo) {
        for (const ej of ejs || []) {
          if (normalizarNombreEjercicio(ej.nombre) === objetivo) {
            const nuevoNombre = formatearNombreModalidad(ej.nombre);
            await supabase
              .from('ejercicios_rutina')
              .update({ nombre: nuevoNombre })
              .eq('id', ej.id);
          }
        }
      }
    }

    const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    const actualizadas = existentes.map((r) => {
      if (r.id !== rutinaId) return r;
      const objetivo = elegirNombreExistente(
        (r.ejercicios_rutina || []).map((e) => e.nombre),
        nombreEjercicio,
        nombreRespaldo || undefined
      );
      if (!objetivo) return r;
      return {
        ...r,
        ejercicios_rutina: (r.ejercicios_rutina || []).map((e) =>
          normalizarNombreEjercicio(e.nombre) === objetivo
            ? { ...e, nombre: formatearNombreModalidad(e.nombre) }
            : e
        ),
      };
    });
    await guardarCacheLocal('rutinas', actualizadas);
    emitirCambioDatos();
  } catch (err) {
    console.warn('No se pudo actualizar modalidad en la rutina:', err);
  }
}

export async function reemplazarEjercicioEnRutina(
  rutinaId: string,
  nombreOriginal: string,
  nombreNuevo: string,
  opciones?: OpcionesReemplazoRutina
): Promise<void> {
  const nombreNuevoFinal = nombreNuevo.trim();
  const { herencia, nombreRespaldo } = opciones ?? {};
  const camposHerencia = herencia
    ? {
        series: herencia.series,
        repeticiones: herencia.repeticiones,
        peso: herencia.peso,
      }
    : {};

  if (!rutinaId.startsWith('local_')) {
    const { data: ejs, error } = await supabase
      .from('ejercicios_rutina')
      .select('*')
      .eq('rutina_id', rutinaId);

    if (error) throw error;

    const objetivo = elegirNombreExistente(
      (ejs || []).map((ej) => ej.nombre),
      nombreOriginal,
      nombreRespaldo
    );

    if (objetivo) {
      for (const ej of ejs || []) {
        if (normalizarNombreEjercicio(ej.nombre) === objetivo) {
          const { error: errUpdate } = await supabase
            .from('ejercicios_rutina')
            .update({ nombre: nombreNuevoFinal, ...camposHerencia })
            .eq('id', ej.id);
          if (errUpdate) throw errUpdate;
        }
      }
    }
  }

  const existentes = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
  await guardarCacheLocal(
    'rutinas',
    existentes.map((r) => {
      if (r.id !== rutinaId) return r;

      const objetivo = elegirNombreExistente(
        r.ejercicios_rutina.map((e) => e.nombre),
        nombreOriginal,
        nombreRespaldo
      );
      if (!objetivo) return r;

      return {
        ...r,
        ejercicios_rutina: r.ejercicios_rutina.map((e) => {
          if (normalizarNombreEjercicio(e.nombre) === objetivo) {
            return { ...e, nombre: nombreNuevoFinal, ...camposHerencia };
          }
          return e;
        }),
      };
    })
  );

  // Sincronizar registros incompletos y borradores de sesión activos
  try {
    if (!rutinaId.startsWith('local_')) {
      const { data: regs } = await supabase
        .from('registros_entrenamiento')
        .select('id')
        .eq('rutina_id', rutinaId)
        .eq('completado', false);

      for (const r of regs || []) {
        const { data: ejsReg } = await supabase
          .from('ejercicios_registro')
          .select('*')
          .eq('registro_id', r.id);

        const objetivo = elegirNombreExistente(
          (ejsReg || []).map((er) => er.nombre),
          nombreOriginal,
          nombreRespaldo
        );
        if (!objetivo) continue;

        for (const er of ejsReg || []) {
          if (normalizarNombreEjercicio(er.nombre) === objetivo) {
            await supabase
              .from('ejercicios_registro')
              .update({ nombre: nombreNuevoFinal, ...camposHerencia })
              .eq('id', er.id);
          }
        }
      }
    }

    // Actualizar borradores activos de la cuenta actual
    const sufijos = await listarSufijosLocales();
    const bKeys = sufijos.filter((k) => k.startsWith('sesion_borrador_'));
    for (const bk of bKeys) {
      const raw = await leerLocal(bk);
      if (raw) {
        const b = JSON.parse(raw) as BorradorSesion;
        const objetivo = elegirNombreExistente(
          (b.ejerciciosState || []).map((es) => es.nombre),
          nombreOriginal,
          nombreRespaldo
        );
        if (!objetivo) continue;

        let cambiado = false;
        const nextStates = (b.ejerciciosState || []).map((es) => {
          if (normalizarNombreEjercicio(es.nombre) === objetivo) {
            cambiado = true;
            return { ...es, nombre: nombreNuevoFinal };
          }
          return es;
        });
        if (cambiado) {
          b.ejerciciosState = nextStates;
          b.updatedAt = Date.now();
          await escribirLocal(bk, JSON.stringify(b));
        }
      }
    }

    await emitirCambioSesionActiva();
    emitirCambioDatos();
  } catch (err) {
    console.warn('Error sincronizando reemplazo de ejercicio:', err);
  }
}

/** Inserta un ejercicio en la rutina conservando el orden y publica el cambio. */
export async function agregarEjercicioARutina(
  rutinaId: string,
  ejercicio: EjercicioNuevo,
  posicion: number,
  registroIdExcluir?: string
): Promise<void> {
  if (rutinaId.startsWith('local_')) {
    const rutinas = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
    await guardarCacheLocal('rutinas', rutinas.map((rutina) => {
      if (rutina.id !== rutinaId) return rutina;
      const items = [...(rutina.ejercicios_rutina || [])].sort((a, b) => a.orden - b.orden);
      const insertAt = Math.min(Math.max(posicion, 0), items.length);
      items.splice(insertAt, 0, { id: `${rutinaId}_${Date.now()}`, rutina_id: rutinaId, ...ejercicio, repeticiones: ejercicio.repsMin ?? ejercicio.repeticiones, orden: insertAt } as any);
      return { ...rutina, ejercicios_rutina: items.map((item, orden) => ({ ...item, orden })) };
    }));
    const rutinaActualizada = (await obtenerCacheLocal<Rutina[]>('rutinas'))?.find((rutina) => rutina.id === rutinaId);
    if (rutinaActualizada) {
      await sincronizarRutinaConRegistrosYActiva(rutinaId, rutinaActualizada.nombre, rutinaActualizada.ejercicios_rutina.map((item) => ({ nombre: item.nombre, series: item.series, repeticiones: item.repeticiones, peso: item.peso, repsMin: item.repsMin, repsMax: item.repsMax, detalles_json: (item as any).detalles_json || (item as any).detallesJson })), registroIdExcluir);
    }
    emitirCambioDatos();
    return;
  }

  const usuarioId = await getUsuarioId();
  const { data: existentes, error: errorSelect } = await supabase
    .from('ejercicios_rutina')
    .select('*')
    .eq('rutina_id', rutinaId)
    .order('orden', { ascending: true });
  if (errorSelect) throw errorSelect;
  const items = [...(existentes || [])].sort((a, b) => a.orden - b.orden);
  const insertAt = Math.min(Math.max(posicion, 0), items.length);
  const { data: nuevo, error: errorInsert } = await supabase
    .from('ejercicios_rutina')
    .insert({ ...ejercicio, repeticiones: ejercicio.repsMin ?? ejercicio.repeticiones, rutina_id: rutinaId, orden: items.length, ...(usuarioId ? { usuario_id: usuarioId } : {}) } as any)
    .select('*')
    .single();
  if (errorInsert) throw errorInsert;
  items.splice(insertAt, 0, nuevo);
  for (let indice = 0; indice < items.length; indice += 1) {
    const { error } = await supabase.from('ejercicios_rutina').update({ orden: -(indice + 1) }).eq('id', items[indice].id);
    if (error) throw error;
  }
  for (let orden = 0; orden < items.length; orden += 1) {
    const { error } = await supabase.from('ejercicios_rutina').update({ orden }).eq('id', items[orden].id);
    if (error) throw error;
  }

  const cache = (await obtenerCacheLocal<Rutina[]>('rutinas')) || [];
  await guardarCacheLocal('rutinas', cache.map((rutina) => {
    if (rutina.id !== rutinaId) return rutina;
    const cacheItems = [...(rutina.ejercicios_rutina || [])].sort((a, b) => a.orden - b.orden);
    cacheItems.splice(insertAt, 0, nuevo as any);
    return { ...rutina, ejercicios_rutina: cacheItems.map((item, orden) => ({ ...item, orden })) };
  }));
  const rutinaActualizada = (await obtenerCacheLocal<Rutina[]>('rutinas'))?.find((rutina) => rutina.id === rutinaId);
  const { data: datosRutina } = await supabase.from('rutinas').select('nombre').eq('id', rutinaId).maybeSingle();
  const nombreRutina = datosRutina?.nombre || rutinaActualizada?.nombre;
  if (nombreRutina) {
    await sincronizarRutinaConRegistrosYActiva(rutinaId, nombreRutina, items.map((item) => ({ nombre: item.nombre, series: item.series, repeticiones: item.repeticiones, peso: item.peso, repsMin: item.repsMin, repsMax: item.repsMax, detalles_json: item.detalles_json })), registroIdExcluir);
  }
  emitirCambioDatos();
}


