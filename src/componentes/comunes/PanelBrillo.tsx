import React from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { noir } from '../../constantes/colores';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Radio de la superficie. Debe coincidir con el radio visual del contenedor. */
  radius?: number;
  /** Margen lateral del filo de luz superior. */
  hairlineInset?: number;
};

/**
 * Superficie de obsidiana con el glow perla del MainDayCard.
 *
 * Se extrajo del home para que cualquier sección nueva (Notas, y las que
 * vengan después) herede exactamente la misma profundidad, borde y filo de
 * luz. El brillo nativo usa un degradado ligero para evitar un lienzo por tarjeta.
 */
function PanelBrillo({
  children,
  style,
  radius = 20,
  hairlineInset = 14,
}: Props) {
  const isWeb = Platform.OS === 'web';

  return (
    <View
      style={[
        styles.base,
        { borderRadius: radius },
        isWeb && styles.webShadow,
        style,
      ]}
    >
      {!isWeb && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(226,239,255,0.07)', 'transparent', 'rgba(226,239,255,0.03)']}
          style={StyleSheet.absoluteFill}
        />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(255, 255, 255, 0.16)', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[
          styles.topHairline,
          { left: hairlineInset, right: hairlineInset },
        ]}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: noir.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#E2EFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.52,
    shadowRadius: 22,
    elevation: 12,
  },
  webShadow: {
    // @ts-ignore boxShadow existe en react-native-web
    boxShadow:
      '0 0 50px 0px rgba(226, 239, 255, 0.52), inset 0 0 90px 0px rgba(226, 239, 255, 0.24)',
    color: '#FFFFFF',
  },
  topHairline: {
    position: 'absolute',
    top: 0,
    height: 1,
    zIndex: 3,
  },
});

export default PanelBrillo;
