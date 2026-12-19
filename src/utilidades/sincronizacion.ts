type DataChangeListener = () => void;

const listeners = new Set<DataChangeListener>();
let revisionDatos = 0;
let avisoPendiente: ReturnType<typeof setTimeout> | null = null;

export function obtenerRevisionDatos(): number {
  return revisionDatos;
}

/**
 * Permite a cualquier pantalla o componente suscribirse a cambios globales
 * de datos (edición de rutinas, asignación de planes, actualizaciones en vivo).
 */
export function subscribirCambioDatos(fn: DataChangeListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Notifica a todos los escuchas que los datos de entrenamiento o rutinas
 * han cambiado. Agrupa notificaciones consecutivas para evitar recargas en cascada.
 */
export function emitirCambioDatos(): void {
  revisionDatos += 1;
  if (avisoPendiente) clearTimeout(avisoPendiente);
  avisoPendiente = setTimeout(() => {
    avisoPendiente = null;
    for (const fn of listeners) {
      try {
        fn();
      } catch (err) {
        console.warn('Error en listener de cambio de datos:', err);
      }
    }
  }, 80);
}
