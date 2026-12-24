import React, {
  Children,
  Component,
  Suspense,
  isValidElement,
  lazy,
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from "react-native-svg";
import { LoadSkiaWeb } from "@shopify/react-native-skia/lib/module/web";

import { CONF, METAL_COLORS } from "./const";
import { resolveRadius } from "./helper";
import type { IMetal, MetalStop } from "./types";

/**
 * Web entry point for the official Reacticx Metal component.
 *
 * The component compiles its SkSL shader lazily during render. CanvasKit is
 * asynchronous on web, so the exact Skia module is imported only after
 * `LoadSkiaWeb` has finished and the Skia singleton has been refreshed. While
 * it loads, a refined rim with the same palette and bevel keeps the logo
 * visually complete and moving instead of collapsing to the bare child.
 */
const CANVASKIT_WASM_PATH = "/canvaskit.wasm";

type MetalModule = {
  Metal: React.ComponentType<IMetal>;
};

let metalPromise: Promise<MetalModule> | null = null;

function loadMetal(): Promise<MetalModule> {
  if (!metalPromise) {
    metalPromise = (async () => {
      await LoadSkiaWeb({
        locateFile: (file: string) =>
          file.endsWith(".wasm") ? CANVASKIT_WASM_PATH : `/${file}`,
      });

      // Other parts of the app import Skia statically. Those imports run before
      // CanvasKit exists, so the singleton still has factories without a
      // backend. Refresh it before importing the exact shader implementation.
      const [{ Skia }, { JsiSkApi }] = await Promise.all([
        import("@shopify/react-native-skia"),
        import("@shopify/react-native-skia/lib/module/skia/web/JsiSkia"),
      ]);
      const skiaApi = JsiSkApi(globalThis.CanvasKit);

      // The package's static `Skia` binding is evaluated when the bundle is
      // first imported. Depending on the Metro environment it can be missing
      // or can still point to factories without a CanvasKit backend. Publish
      // the ready API globally and refresh the binding when it exists.
      (
        globalThis as unknown as { SkiaApi?: typeof skiaApi }
      ).SkiaApi = skiaApi;

      if (Skia) {
        Object.assign(Skia, skiaApi);
      }

      return import("./metal-skia");
    })().catch((error) => {
      // Allow a retry if CanvasKit could not be fetched (for example offline).
      metalPromise = null;
      throw error;
    });
  }

  return metalPromise;
}

/** Empieza a cargar CanvasKit y el shader durante la intro para que el logo
 *  metálico esté listo en cuanto se revele la app. */
export function precargarMetal(): void {
  void loadMetal().catch(() => {});
}

const LazyMetal = lazy(async () => {
  const module = await loadMetal();
  return { default: module.Metal };
});

type MetalStyle = {
  style?: StyleProp<ViewStyle>;
  borderWidth?: number;
  borderRadius?: number;
  opacity?: number;
  glow?: number;
  colors?: readonly MetalStop[];
  paused?: boolean;
  children?: React.ReactNode;
};

function getPaletteColor(colors: readonly MetalStop[] | undefined): string {
  const palette =
    colors && colors.length > 0 ? colors : METAL_COLORS.chromatic;
  const middle = palette[Math.min(Math.floor(palette.length / 2), palette.length - 1)];
  const stop = middle ?? "#B74616";

  return typeof stop === "string" ? stop : stop.color;
}

/**
 * Vista de respaldo mientras CanvasKit carga (o si no puede cargar). Mantiene
 * exactamente el mismo borde, radio, grosor y paleta que el Metal original y,
 * en formas circulares, añade un barrido continuo del gradiente para no perder
 * el dinamismo del shader mientras llega el WebAssembly.
 */
const MetalFallback = memo(function MetalFallback({
  children,
  colors,
  borderWidth = CONF.borderWidth,
  borderRadius,
  opacity = CONF.opacity,
  glow = CONF.glow,
  paused = false,
  style,
}: MetalStyle) {
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const [reducirMovimiento] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  const giro = useRef(new Animated.Value(0)).current;
  const idUnico = useId().replace(/:/g, "");
  const gradientId = `metal-web-fallback-${idUnico || "ring"}`;

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;

    setMeasured((previous) =>
      previous.width === width && previous.height === height
        ? previous
        : { width, height },
    );
  }, []);

  const childRadius = useMemo<StyleProp<ViewStyle>>(() => {
    const [child] = Children.toArray(children);

    return isValidElement<{ style?: StyleProp<ViewStyle> }>(child)
      ? child.props.style
      : undefined;
  }, [children]);

  const radius = resolveRadius(
    borderRadius,
    measured.width,
    measured.height,
    childRadius,
    style,
  );

  const ringColor = getPaletteColor(colors);
  const radioAnillo = Math.max(
    0,
    Math.min(measured.width, measured.height) / 2 - borderWidth / 2,
  );
  const grosorCresta = Math.max(0.75, borderWidth * 0.14);

  const stops = useMemo(() => {
    const palette = (
      colors && colors.length > 0 ? colors : METAL_COLORS.chromatic
    ).slice(0, 8);
    const base = palette.map((stop) =>
      typeof stop === "string"
        ? { color: stop, alpha: 1 }
        : { color: stop.color, alpha: stop.alpha },
    );
    // El shader original refleja la paleta para que el primer y el último
    // color se encuentren; replicamos ese espejo en el gradiente web.
    const mirrored =
      base.length > 2 ? [...base, ...base.slice(1, -1).reverse()] : base;

    return mirrored.map((stop, index, list) => ({
      ...stop,
      offset: list.length > 1 ? index / (list.length - 1) : 0,
    }));
  }, [colors]);

  const esCirculo =
    measured.width > 0 &&
    measured.height > 0 &&
    Math.abs(measured.width - measured.height) <= 1 &&
    Math.abs(radius - Math.min(measured.width, measured.height) / 2) <= 1;

  useEffect(() => {
    if (!esCirculo || reducirMovimiento || paused) {
      if (!paused) {
        giro.setValue(0);
      }
      return;
    }

    const animacion = Animated.loop(
      Animated.timing(giro, {
        toValue: 1,
        duration: 7000,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    );

    animacion.start();

    return () => animacion.stop();
  }, [esCirculo, reducirMovimiento, paused, giro]);

  const rotacion = useMemo(
    () =>
      giro.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "360deg"],
      }),
    [giro],
  );

  return (
    <View style={style} onLayout={onLayout}>
      {children}

      {measured.width > 0 && measured.height > 0 ? (
        esCirculo ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.rim,
              {
                width: measured.width,
                height: measured.height,
                transform: [{ rotate: rotacion }],
                ...(typeof document !== "undefined"
                  ? {
                      filter: `drop-shadow(0 0 ${Math.max(
                        6,
                        borderWidth * 1.5,
                      )}px ${ringColor}88)`,
                    }
                  : {}),
              },
            ]}
          >
            <Svg
              width={measured.width}
              height={measured.height}
              viewBox={`0 0 ${measured.width} ${measured.height}`}
            >
              <Defs>
                <SvgLinearGradient
                  id={gradientId}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  {stops.map((stop, index) => (
                    <Stop
                      key={`${stop.color}-${index}`}
                      offset={stop.offset}
                      stopColor={stop.color}
                      stopOpacity={stop.alpha}
                    />
                  ))}
                </SvgLinearGradient>
              </Defs>
              <Circle
                cx={measured.width / 2}
                cy={measured.height / 2}
                r={radioAnillo}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth={borderWidth}
                opacity={opacity}
              />
              <Circle
                cx={measured.width / 2}
                cy={measured.height / 2}
                r={radioAnillo + borderWidth * 0.18}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={grosorCresta}
                opacity={opacity * 0.12}
              />
              <Circle
                cx={measured.width / 2}
                cy={measured.height / 2}
                r={Math.max(0, radioAnillo - borderWidth * 0.18)}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={grosorCresta}
                opacity={opacity * 0.08}
              />
            </Svg>
          </Animated.View>
        ) : (
          <View
            pointerEvents="none"
            style={[
              styles.rim,
              {
                width: measured.width,
                height: measured.height,
                borderWidth,
                borderRadius: radius,
                borderColor: ringColor,
                opacity,
                shadowColor: ringColor,
                shadowOpacity: glow * 0.5,
                shadowRadius: Math.max(6, borderWidth * 2.5),
              },
            ]}
          />
        )
      ) : null}
    </View>
  );
});

interface MetalErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface MetalErrorBoundaryState {
  failed: boolean;
}

class MetalErrorBoundary extends Component<
  MetalErrorBoundaryProps,
  MetalErrorBoundaryState
> {
  constructor(props: MetalErrorBoundaryProps) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("Metal web render error caught:", error);
  }

  render() {
    if (this.state.failed) {
      return this.props.fallback;
    }

    return this.props.children;
  }
}

const subscribeToClient = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export const Metal: React.FC<IMetal> = (props) => {
  // Expo Router also renders these screens on the server. CanvasKit is a
  // browser-only binary, so the server snapshot gets the static rim and the
  // client snapshot resolves the lazy Skia module. `useSyncExternalStore`
  // makes the server/client distinction explicit without a cascading effect.
  const clientReady = useSyncExternalStore(
    subscribeToClient,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (!clientReady) {
    return <MetalFallback {...props} />;
  }

  return (
    <MetalErrorBoundary fallback={<MetalFallback {...props} />}>
      <Suspense fallback={<MetalFallback {...props} />}>
        <LazyMetal {...props} />
      </Suspense>
    </MetalErrorBoundary>
  );
};

Metal.displayName = "Metal";

const styles = StyleSheet.create({
  rim: {
    position: "absolute",
    top: 0,
    left: 0,
  },
});
