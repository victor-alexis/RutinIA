import { useEffect, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type FontScale = {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
};

type SpaceScale = {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
};

export type Layout = {
  /** Screen width (reactive, updates on rotate/resize) */
  width: number;
  /** Screen height (reactive) */
  height: number;
  /** true when width > height */
  isLandscape: boolean;
  /** true when width < 380 px (narrow mobile phones) */
  isCompact: boolean;
  /** true when width >= 768 px (tablet / desktop) */
  isTablet: boolean;
  /**
   * Horizontal padding for screen edges.
   * 16 on compact, 20 on phone, 24+ on tablet.
   * Always >= insets.left/right so notch is respected in landscape.
   */
  gutter: number;
  /**
   * Maximum content width for centered layouts (tablet/landscape).
   * In portrait phone: equals `width` (full width).
   */
  contentMaxWidth: number;
  /** Safe-area inset at the top (status bar / Dynamic Island) */
  topInset: number;
  /** Safe-area inset at the bottom (home indicator) */
  bottomInset: number;
  /** Minimum safe bottom padding that guarantees clearance over home indicator */
  safeBottom: number;
  /** Safe-area inset at the left (notch in landscape) */
  leftInset: number;
  /** Safe-area inset at the right (notch in landscape) */
  rightInset: number;
  /** Reactive keyboard height (supports web visualViewport and native) */
  keyboardHeight: number;
  /** true if virtual keyboard is open */
  isKeyboardVisible: boolean;
  /** Altura total de la barra de pestañas (contentHeight + barBottomPadding) */
  tabBarHeight: number;
  /** Altura del dock y separación respecto al área segura inferior. */
  tabBarContentHeight: number;
  tabBarBottomOffset: number;
  /** Relleno inferior optimizado de la barra sobre el borde físico (≈10 px portrait / 4 px landscape) */
  barBottomPadding: number;
  /** Typography scale (slightly adjusted on isCompact) */
  fontScale: FontScale;
  /** Spacing scale */
  spaceScale: SpaceScale;
};

/**
 * Central hook for responsive layout across Rutinia.
 * Uses `useWindowDimensions()` (reactive) instead of `Dimensions.get` (static).
 * All screens and components should call this instead of hard-coding px values.
 */
export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const isLandscape = width > height;
  const isCompact = width < 380;
  const isTablet = width >= 768;

  // Gutter: 16 in compact, 20 normal, 24+ in tablet. Must respect lateral notch.
  const baseGutter = isCompact ? 16 : isTablet ? 24 : 20;
  const gutter = Math.max(baseGutter, insets.left, insets.right);

  // Content max width: ~720 centered on tablet/landscape, full width on portrait mobile
  const contentMaxWidth = isTablet || isLandscape ? Math.min(width - gutter * 2, 720) : width;

  // Insets: en web NO usar iosBottomFallback (34/12 px).
  // Usar exclusivamente el valor real de env(safe-area-inset-*).
  // Mantener fallback únicamente para plataformas nativas donde insets.bottom sea 0.
  let resolvedBottomInset = insets.bottom;
  let resolvedTopInset = insets.top;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      try {
        const computed = window.getComputedStyle(document.documentElement);
        if (resolvedBottomInset === 0) {
          const sabVal = parseFloat(computed.getPropertyValue('--sab'));
          if (!isNaN(sabVal) && sabVal > 0) {
            resolvedBottomInset = sabVal;
          }
        }
        if (resolvedTopInset === 0) {
          const satVal = parseFloat(computed.getPropertyValue('--sat'));
          if (!isNaN(satVal) && satVal > 0) {
            resolvedTopInset = satVal;
          }
        }
      } catch {}

      // Si env(safe-area-inset-bottom) sigue en 0 en un iPhone con home indicator (screen.height >= 812),
      // usa un fallback de 34 px en portrait y 21 px en landscape SOLO en iOS web standalone
      if (resolvedBottomInset === 0) {
        const isIOS =
          /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isStandalone =
          Boolean((navigator as any)?.standalone) ||
          (window.matchMedia ? window.matchMedia('(display-mode: standalone)').matches : false);

        if (isIOS && isStandalone) {
          const scrH = Math.max(window.screen.width, window.screen.height);
          if (scrH >= 812) {
            resolvedBottomInset = isLandscape ? 21 : 34;
          }
        }
      }
    }
  } else if (Platform.OS === 'ios' && resolvedBottomInset === 0) {
    resolvedBottomInset = isLandscape ? 12 : 34;
  }

  // Safe bottom padding para barras de pestañas, docks y scrollviews (exacto sin dobles fallbacks)
  const safeBottom = resolvedBottomInset;

  const tabBarContentHeight = isLandscape ? 44 : 52;
  // En iOS el indicador de inicio ocupa la parte inferior del área segura.
  // Acercamos las etiquetas al borde conservando separación del indicador.
  const tabBarBottomOffset = Platform.OS === 'ios'
    ? Math.max(0, safeBottom - (isLandscape ? 4 : 14))
    : Platform.OS === 'android'
      ? Math.max(0, safeBottom - 6)
      : width < 768
        ? Math.max(2, safeBottom - 14)
        : Math.max(safeBottom, isLandscape ? 4 : 8);
  const barBottomPadding = isLandscape ? 4 : Math.max(8, Math.round(resolvedBottomInset * 0.3));
  const tabBarHeight = tabBarContentHeight + tabBarBottomOffset;

  // Web visualViewport & Native Keyboard listener
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.visualViewport) return;

      const handleResize = () => {
        if (!window.visualViewport) return;
        const currentVisualHeight = window.visualViewport.height;
        const windowHeight = window.innerHeight;
        const diff = Math.max(0, windowHeight - currentVisualHeight);
        // Only consider it a keyboard if difference is significant (> 120px)
        setKeyboardHeight(diff > 120 ? diff : 0);
      };

      const vv = window.visualViewport;
      vv.addEventListener('resize', handleResize);
      vv.addEventListener('scroll', handleResize);
      return () => {
        vv.removeEventListener('resize', handleResize);
        vv.removeEventListener('scroll', handleResize);
      };
    } else {
      const showSub = Keyboard.addListener(
        Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
        (e) => setKeyboardHeight(e.endCoordinates.height)
      );
      const hideSub = Keyboard.addListener(
        Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
        () => setKeyboardHeight(0)
      );
      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }
  }, []);

  const fontScale: FontScale = {
    xs: isCompact ? 10 : 11,
    sm: isCompact ? 12 : 13,
    md: isCompact ? 14 : 15,
    lg: isCompact ? 17 : 18,
    xl: isCompact ? 19 : 21,
    xxl: isCompact ? 23 : 25,
  };

  const spaceScale: SpaceScale = {
    xs: isCompact ? 4 : 6,
    sm: isCompact ? 8 : 10,
    md: isCompact ? 12 : 14,
    lg: isCompact ? 16 : 18,
    xl: isCompact ? 20 : 24,
  };

  return {
    width,
    height,
    isLandscape,
    isCompact,
    isTablet,
    gutter,
    contentMaxWidth,
    topInset: resolvedTopInset,
    bottomInset: resolvedBottomInset,
    safeBottom,
    tabBarHeight,
    tabBarContentHeight,
    tabBarBottomOffset,
    barBottomPadding,
    leftInset: insets.left,
    rightInset: insets.right,
    keyboardHeight,
    isKeyboardVisible: keyboardHeight > 0,
    fontScale,
    spaceScale,
  };
}
