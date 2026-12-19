import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  useReducedMotion,
  Easing,
  interpolate,
  cancelAnimation,
} from 'react-native-reanimated';
import { fuentes } from '../../constantes/colores';

const SPARKLE_PATH =
  'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z';

export interface YoungNewtButtonProps {
  title?: string;
  loadingTitle?: string;
  loading?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  highlightHue?: string;
  /** Ocupa todo el ancho disponible. No altera animaciones, colores ni el tamaño por defecto. */
  fullWidth?: boolean;
}

export default function BotonYoungNewt({
  title = 'Añadir al Día',
  loadingTitle = 'Añadiendo...',
  loading = false,
  onPress,
  disabled = false,
  fullWidth = false,
}: YoungNewtButtonProps) {
  const pressed = useSharedValue(0);
  const flicker = useSharedValue(1);
  const reducirMovimiento = useReducedMotion();

  useEffect(() => {
    if (reducirMovimiento) return;
    flicker.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 1000, easing: Easing.linear }),
        withTiming(1, { duration: 1000, easing: Easing.linear }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(flicker);
  }, [flicker, reducirMovimiento]);

  const handlePressIn = () => {
    pressed.value = withTiming(1, { duration: 120 });
  };

  const handlePressOut = () => {
    pressed.value = withTiming(0, { duration: 250 });
  };

  const animatedBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pressed.value, [0, 1], [1, 0.96]) }],
  }));

  const animatedSvgStyle = useAnimatedStyle(() => ({
    opacity: flicker.value,
  }));

  const displayText = loading ? loadingTitle : title;

  return (
    <Animated.View style={[styles.wrapper, fullWidth && styles.wrapperFull, animatedBtnStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed: isPressed }) => [
          styles.button,
          fullWidth && styles.buttonFull,
          isPressed && styles.buttonActive,
          disabled && { opacity: 0.5 },
        ]}
      >
        {/* Sparkle SVG Icon with Flicker animation */}
        <Animated.View style={[styles.iconWrapper, animatedSvgStyle]}>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path
              d={SPARKLE_PATH}
              fill="#E8E8E8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

        <Text style={styles.letter}>{displayText}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  wrapperFull: {
    alignSelf: 'stretch',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 190,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: '#101010',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  buttonFull: {
    width: '100%',
  },
  buttonActive: {
    backgroundColor: 'rgba(28, 36, 52, 0.85)',
    borderColor: 'rgba(120, 180, 255, 0.6)',
  },
  iconWrapper: {
    marginRight: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lettersRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  letter: {
    fontSize: 12.5,
    fontFamily: fuentes.bold,
    letterSpacing: 0.3,
  },
});
