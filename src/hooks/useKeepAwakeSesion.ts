import { useEffect } from 'react';
import { Platform } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG_KEEP_AWAKE = 'rutinia-sesion-activa';

/**
 * Mantiene la pantalla encendida mientras la sesión de entrenamiento está activa
 * (iOS, Android y Web cuando el navegador soporta Wake Lock API).
 */
export function useKeepAwakeSesion(activo: boolean): void {
  useEffect(() => {
    if (!activo) {
      deactivateKeepAwake(TAG_KEEP_AWAKE).catch(() => undefined);
      return;
    }

    let cancelado = false;
    const activar = () => {
      if (cancelado) return;
      activateKeepAwakeAsync(TAG_KEEP_AWAKE).catch(() => undefined);
    };

    activar();

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const alCambiarVisibilidad = () => {
        if (document.visibilityState === 'visible') {
          activar();
        }
      };
      document.addEventListener('visibilitychange', alCambiarVisibilidad);
      return () => {
        cancelado = true;
        document.removeEventListener('visibilitychange', alCambiarVisibilidad);
        deactivateKeepAwake(TAG_KEEP_AWAKE).catch(() => undefined);
      };
    }

    return () => {
      cancelado = true;
      deactivateKeepAwake(TAG_KEEP_AWAKE).catch(() => undefined);
    };
  }, [activo]);
}
