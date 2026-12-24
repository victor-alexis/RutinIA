import {
  actualizarEstadoRegistro,
  actualizarOrdenEjerciciosRegistro,
  eliminarEjerciciosObsoletos,
  guardarNotaSesion,
  persistirLoteEjerciciosSesion,
  sincronizarNotasEjercicios,
} from '../servicios/registros';
import { escribirLocal, leerLocal } from './almacenamientoLocal';
import { emitirCambioDatos } from './sincronizacion';

const CLAVE_COLA_OFFLINE = 'pref_cola_offline_sesiones_v1';

export type EjercicioExistenteOffline = {
  id: string;
  orden: number;
  datos: Parameters<typeof persistirLoteEjerciciosSesion>[0][number]['datos'];
};

export type EjercicioNuevoOffline = {
  orden: number;
  datos: Parameters<typeof persistirLoteEjerciciosSesion>[1][number]['datos'];
};

export type SesionPendienteOffline = {
  registroId: string;
  fecha: string;
  segundosFinales: number;
  planId: string | null;
  planNombre: string | null;
  rutinaNombre: string | null;
  existentes: EjercicioExistenteOffline[];
  nuevos: EjercicioNuevoOffline[];
  notasEjercicios: { nombre: string; nota?: string }[];
  creadoEn: number;
};

let sincronizando = false;

export function esErrorDeRed(error: unknown): boolean {
  const msg = String(
    (error as { message?: string; code?: string })?.message ||
      (error as { code?: string })?.code ||
      error ||
      ''
  ).toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('tardó demasiado') ||
    msg.includes('abort') ||
    msg.includes('offline') ||
    msg.includes('connection') ||
    msg.includes('failed to fetch') ||
    msg.includes('econn') ||
    msg.includes('enotfound')
  );
}

async function leerCola(): Promise<SesionPendienteOffline[]> {
  const raw = await leerLocal(CLAVE_COLA_OFFLINE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SesionPendienteOffline[]) : [];
  } catch {
    return [];
  }
}

async function guardarCola(items: SesionPendienteOffline[]): Promise<void> {
  await escribirLocal(CLAVE_COLA_OFFLINE, JSON.stringify(items));
}

export async function encolarSesionOffline(item: SesionPendienteOffline): Promise<void> {
  const cola = await leerCola();
  const filtrada = cola.filter((prev) => prev.registroId !== item.registroId);
  filtrada.push(item);
  await guardarCola(filtrada);
}

export async function contarSesionesOfflinePendientes(): Promise<number> {
  const cola = await leerCola();
  return cola.length;
}

async function ejecutarEnvioSesion(item: SesionPendienteOffline): Promise<void> {
  const { idsConservados, idsConOrden, limpiezaSegura } = await persistirLoteEjerciciosSesion(
    item.existentes,
    item.nuevos
  );

  if (limpiezaSegura) {
    await eliminarEjerciciosObsoletos(item.registroId, idsConservados);
  }
  await actualizarOrdenEjerciciosRegistro(idsConOrden);
  await actualizarEstadoRegistro(item.registroId, {
    completado: true,
    plan_id: item.planId,
    plan_nombre: item.planNombre,
    rutina_nombre: item.rutinaNombre,
  });
  await guardarNotaSesion(item.registroId, '', item.segundosFinales);
  await sincronizarNotasEjercicios(item.registroId, item.notasEjercicios);
}

/**
 * Reintenta subir las sesiones encoladas por falta de conexión.
 * Seguro de invocar múltiples veces en paralelo.
 */
export async function sincronizarColaOffline(): Promise<{ sincronizadas: number; pendientes: number }> {
  if (sincronizando) return { sincronizadas: 0, pendientes: await contarSesionesOfflinePendientes() };
  sincronizando = true;
  try {
    const cola = await leerCola();
    if (cola.length === 0) return { sincronizadas: 0, pendientes: 0 };

    const restantes: SesionPendienteOffline[] = [];
    let sincronizadas = 0;

    for (const item of cola) {
      try {
        await ejecutarEnvioSesion(item);
        sincronizadas += 1;
      } catch (err) {
        if (esErrorDeRed(err)) {
          restantes.push(item);
        } else {
          console.warn('Error definitivo al sincronizar sesión offline:', item.registroId, err);
          // Conservamos la entrada si aún no pudo procesarse para no perder datos silenciosamente.
          restantes.push(item);
        }
      }
    }

    await guardarCola(restantes);
    if (sincronizadas > 0) {
      emitirCambioDatos();
    }
    return { sincronizadas, pendientes: restantes.length };
  } finally {
    sincronizando = false;
  }
}
