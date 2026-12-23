import { Platform } from 'react-native';

type DatosAviso = {
  registroId: string;
  nombre: string;
  tiempo: string;
  completadas: number;
  total: number;
  pausado: boolean;
};

export type ResultadoAviso = 'enviado' | 'denegado' | 'no_disponible' | 'error';

export function admiteAvisoEntrenamiento(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' &&
    window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator;
}

function esperarActivacion(registro: ServiceWorkerRegistration): Promise<void> {
  if (registro.active) return Promise.resolve();
  const trabajador = registro.installing || registro.waiting;
  if (!trabajador) return Promise.reject(new Error('Trabajador no disponible'));
  return new Promise((resolve, reject) => {
    const terminar = (error?: Error) => {
      clearTimeout(limite);
      trabajador.removeEventListener('statechange', revisar);
      if (error) reject(error);
      else resolve();
    };
    const revisar = () => {
      if (trabajador.state === 'activated') terminar();
      else if (trabajador.state === 'redundant') terminar(new Error('Trabajador descartado'));
    };
    const limite = setTimeout(() => terminar(new Error('Tiempo de activación agotado')), 10000);
    trabajador.addEventListener('statechange', revisar);
    revisar();
  });
}

/** Publica una instantánea únicamente después de una acción explícita del usuario. */
export async function enviarAvisoEntrenamiento(datos: DatosAviso): Promise<ResultadoAviso> {
  if (!admiteAvisoEntrenamiento()) return 'no_disponible';
  try {
    const permiso = Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission;
    if (permiso !== 'granted') return 'denegado';
    // Un ámbito propio evita reemplazar otros trabajadores de la PWA.
    const registro = await navigator.serviceWorker.register('/sw-entrenamiento.js', {
      scope: '/notificaciones-entrenamiento/',
    });
    await esperarActivacion(registro);
    await registro.showNotification('RutinIA · ' + datos.nombre, {
      body: `${datos.pausado ? 'En pausa' : 'En curso'} · ${datos.tiempo} · ${datos.completadas}/${datos.total} series`,
      icon: '/icon-192.png',
      tag: 'rutinia-entrenamiento',
      data: { registroId: datos.registroId },
    });
    return 'enviado';
  } catch (error) {
    console.warn('[RutinIA] No se pudo mostrar el aviso de entrenamiento:', error);
    return 'error';
  }
}
