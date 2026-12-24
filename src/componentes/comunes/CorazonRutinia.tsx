import { memo } from 'react';
import { Path, Svg } from 'react-native-svg';

/**
 * Trazado vectorial del corazón de Rutinia (viewBox 24x24).
 * Se dibuja como SVG para no depender de fuentes de iconos: así el corazón
 * aparece nítido desde el primer frame, incluso antes de que carguen las
 * fuentes o CanvasKit en web/PWA.
 */
export const CORAZON_RUTINIA_PATH =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

export interface CorazonRutiniaProps {
  /** Ancho del icono en px. El corazón ocupa ~83% del ancho del viewBox. */
  size?: number;
  color?: string;
}

export const CorazonRutinia = memo(function CorazonRutinia({
  size = 24,
  color = '#FFFFFF',
}: CorazonRutiniaProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={CORAZON_RUTINIA_PATH} fill={color} />
    </Svg>
  );
});
