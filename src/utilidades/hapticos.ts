import { Platform, Vibration } from 'react-native';

/**
 * Utilidad de vibración háptica semántica multiplataforma (iOS, Android y Web).
 * Falla silenciosamente si el dispositivo o navegador bloquea la vibración.
 */
const ejecutarPatron = (patron: number | number[]) => {
  try {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        typeof window.navigator !== 'undefined' &&
        typeof window.navigator.vibrate === 'function'
      ) {
        window.navigator.vibrate(patron);
      }
      return;
    }

    if (Platform.OS === 'ios') {
      // En iOS Vibration.vibrate ignora la duración y usa un pulso corto del sistema.
      Vibration.vibrate(typeof patron === 'number' ? patron : 15);
      return;
    }

    Vibration.vibrate(patron);
  } catch {
    // Silencioso en caso de bloqueo por política de navegador o entorno sin soporte
  }
};

export const vibrarBoton = (ms = 12) => {
  ejecutarPatron(ms);
};

/** Toque ligero para teclas del teclado numérico y controles rápidos. */
export const vibrarTecla = () => {
  ejecutarPatron(8);
};

/** Confirmación doble al completar una serie o lograr una marca. */
export const vibrarExito = () => {
  if (Platform.OS === 'ios') {
    ejecutarPatron(15);
    return;
  }
  ejecutarPatron([0, 14, 45, 22]);
};

/** Pulso firme para fallo muscular (RIR 0). */
export const vibrarFallo = () => {
  ejecutarPatron(26);
};

/** Triple pulso distintivo al finalizar el temporizador de descanso. */
export const vibrarFinDescanso = () => {
  if (Platform.OS === 'ios') {
    ejecutarPatron(20);
    setTimeout(() => ejecutarPatron(20), 180);
    setTimeout(() => ejecutarPatron(25), 360);
    return;
  }
  ejecutarPatron([0, 35, 75, 35, 75, 55]);
};

/** Aviso corto para validaciones o bloqueos suaves. */
export const vibrarAlerta = () => {
  ejecutarPatron(18);
};
