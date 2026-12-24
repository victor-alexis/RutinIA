import { memo, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { fuentes, noir } from '../../constantes/colores';
import { vibrarBoton, vibrarExito, vibrarFallo } from '../../utilidades/hapticos';
import { DROPSET_MAX_DROPS, calcularKgSugeridoDrop } from '../../constantes/entrenamiento';
import type {
  CargaSerie,
  ModoMetricaCardio,
  ModoTiempoCardio,
  TipoCarga,
  TipoSerieRegistro,
} from '../../tipos';
import { formatearDetalleCarga } from '../../utilidades/cargasEjercicio';
import { debeSugerirSubirCarga, estadoRangoRepeticiones } from '../../utilidades/calculadoraFuerza';
import {
  ZONAS_INTENSIDAD_CARDIO,
  formatearDuracionCeldaCardio,
  formatearIntensidadCardio,
  obtenerZonaIntensidad,
} from '../../utilidades/cardio';

export type CampoFocoTabla =
  | 'kg'
  | 'reps'
  | 'rir'
  | 'parciales'
  | 'pesoI'
  | 'repsI'
  | 'tiempo'
  | 'metricaCardio'
  | 'intensidad';

interface SerieItem {
  id?: string;
  setNum: number;
  peso: string;
  reps: string;
  pesoI?: string;
  repsI?: string;
  repsMin?: number;
  repsMax?: number;
  carga?: CargaSerie;
  cargaI?: CargaSerie;
  rir?: string;
  completado: boolean;
  previa?: string;
  repsParciales?: number;
  esRestPause?: boolean;
  tipo?: TipoSerieRegistro;
  estado?: 'normal' | 'fallo' | 'no_hecha';
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
  drops?: {
    orden: number;
    peso: string;
    reps: string;
    rir?: string;
    completado?: boolean;
  }[];
  insignia?: { tipo: 'pr' | 'sobrecarga'; texto: string } | null;
}

interface Props {
  ejIdx: number;
  series: SerieItem[];
  esUnilateral?: boolean;
  esCardio?: boolean;
  nombreEjercicio?: string;
  cargandoPrevia?: boolean;
  focusCampoActivo?: {
    sIdx: number;
    campo: CampoFocoTabla;
    dropIdx?: number;
  } | null;
  onFocusCampo: (sIdx: number, campo: CampoFocoTabla, dropIdx?: number) => void;
  onToggleCompletado: (sIdx: number, dropIdx?: number) => void;
  onAnadirSerie: () => void;
  onEliminarSerie: (sIdx: number) => void;
  onActualizarSerie: (sIdx: number, patch: Partial<SerieItem>) => void;
  onToggleUnilateral?: () => void;
  /**
   * Registra el nodo de la fila que contiene el campo activo para que el
   * contenedor pueda desplazar la tabla y mantenerlo visible sobre el teclado.
   */
  registrarNodoFoco?: (nodo: View | null) => void;
  modoKg?: TipoCarga;
  modoReps?: 'reps' | 'rango';
  modoTiempo?: ModoTiempoCardio;
  modoMetricaCardio?: ModoMetricaCardio;
  resumenEquipo?: string;
  onConfigurarCarga?: () => void;
  onCambiarModoKg?: (modo: TipoCarga) => void;
  onCambiarModoReps?: (modo: 'reps' | 'rango') => void;
  onCambiarModoTiempo?: (modo: ModoTiempoCardio) => void;
  onCambiarModoMetricaCardio?: (modo: ModoMetricaCardio) => void;
}

function SkeletonPrevia() {
  const opacidad = useSharedValue(0.3);
  useEffect(() => {
    opacidad.value = withRepeat(withTiming(0.75, { duration: 700 }), -1, true);
  }, [opacidad]);
  const style = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return <Animated.View style={[styles.skeletonPrevia, style]} />;
}

const HIT_SLOP_HEADER = { top: 10, bottom: 10, left: 6, right: 6 };
const HIT_SLOP_ESTADO = { top: 10, bottom: 10, left: 6, right: 6 };

const TablaSeriesFocus = memo(function TablaSeriesFocus({
  series,
  esUnilateral = false,
  esCardio = false,
  nombreEjercicio,
  cargandoPrevia = false,
  focusCampoActivo,
  onFocusCampo,
  onToggleCompletado,
  onAnadirSerie,
  onEliminarSerie,
  onActualizarSerie,
  registrarNodoFoco,
  modoKg = 'kg',
  modoReps = 'reps',
  modoTiempo = 'min',
  modoMetricaCardio = 'velocidad',
  resumenEquipo,
  onConfigurarCarga,
  onCambiarModoKg,
  onCambiarModoReps,
  onCambiarModoTiempo,
  onCambiarModoMetricaCardio,
}: Props) {
  const [menuSerieIdx, setMenuSerieIdx] = useState<number | null>(null);
  const [dropdownColumna, setDropdownColumna] = useState<
    'kg' | 'reps' | 'rir' | 'estado' | 'tiempo' | 'metricaCardio' | 'intensidad' | null
  >(null);
  const [selectorRirSerieIdx, setSelectorRirSerieIdx] = useState<number | null>(null);

  const abrirMenu = (idx: number) => {
    vibrarBoton(12);
    setMenuSerieIdx(idx);
  };

  const cerrarMenu = () => {
    setMenuSerieIdx(null);
  };

  const serieSeleccionada = menuSerieIdx !== null ? series[menuSerieIdx] : null;
  const dropsActuales = serieSeleccionada?.drops || [];
  const puedeAnadirDrop = dropsActuales.length < DROPSET_MAX_DROPS;
  const primeraIncompleta = series.findIndex((s) => !s.completado && s.estado !== 'no_hecha');
  const sugerirSubirCarga = debeSugerirSubirCarga(series);
  const indiceUltimaTrabajada = series.map((serie) => serie.estado !== 'no_hecha').lastIndexOf(true);
  const indiceEstadoRaw = focusCampoActivo?.sIdx ?? (primeraIncompleta >= 0 ? primeraIncompleta : 0);
  const indiceEstado = series[indiceEstadoRaw] ? indiceEstadoRaw : null;
  const serieEstado = indiceEstado !== null ? series[indiceEstado] : null;

  const handleAnadirDrop = () => {
    if (menuSerieIdx === null || !serieSeleccionada || !puedeAnadirDrop) return;

    const baseKg = parseFloat(serieSeleccionada.peso) || 0;
    const sugerido = calcularKgSugeridoDrop(baseKg);

    const nuevoDrop = {
      orden: dropsActuales.length + 1,
      peso: sugerido,
      reps: '',
      rir: '0',
      completado: false,
    };

    onActualizarSerie(menuSerieIdx, {
      drops: [...dropsActuales, nuevoDrop],
    });
    cerrarMenu();
  };

  const handleEliminarDrop = (sIdx: number, dIdx: number) => {
    const serie = series[sIdx];
    if (!serie) return;
    const drops = (serie.drops || [])
      .filter((_, index) => index !== dIdx)
      .map((drop, index) => ({ ...drop, orden: index + 1 }));
    onActualizarSerie(sIdx, { drops });
  };

  const handleToggleParciales = () => {
    if (menuSerieIdx === null || !serieSeleccionada) return;
    const actual = serieSeleccionada.repsParciales || 0;
    const nuevo = actual > 0 ? 0 : 3;
    onActualizarSerie(menuSerieIdx, {
      repsParciales: nuevo,
    });
    if (nuevo > 0) {
      onFocusCampo(menuSerieIdx, 'parciales');
    }
    cerrarMenu();
  };

  const handleToggleRestPause = () => {
    if (menuSerieIdx === null || !serieSeleccionada) return;
    onActualizarSerie(menuSerieIdx, {
      esRestPause: !serieSeleccionada.esRestPause,
    });
    cerrarMenu();
  };

  const aplicarEstadoSerie = (patch: Partial<SerieItem>) => {
    if (indiceEstado === null) return;
    onActualizarSerie(indiceEstado, patch);
    setDropdownColumna(null);
  };

  const aplicarEstadoATodas = (completado: boolean) => {
    series.forEach((serie, idx) => {
      onActualizarSerie(idx, {
        completado,
        estado: serie.estado === 'no_hecha' ? 'normal' : serie.estado,
      });
    });
    setDropdownColumna(null);
  };

  const handleToggleCalentamiento = () => {
    if (menuSerieIdx === null || !serieSeleccionada) return;
    onActualizarSerie(menuSerieIdx, {
      tipo: serieSeleccionada.tipo === 'calentamiento' ? 'normal' : 'calentamiento',
    });
    cerrarMenu();
  };

  const handleToggleIntervalo = () => {
    if (menuSerieIdx === null || !serieSeleccionada) return;
    onActualizarSerie(menuSerieIdx, {
      tipo: serieSeleccionada.tipo === 'intervalo' ? 'normal' : 'intervalo',
    });
    cerrarMenu();
  };

  const handleEliminar = () => {
    if (menuSerieIdx === null) return;
    onEliminarSerie(menuSerieIdx);
    cerrarMenu();
  };

  // ── Helpers para etiquetas de modo ───────────────────────────────────────────
  const labelModoKg: Record<TipoCarga, string> = {
    kg: 'KG',
    placas: 'PLACAS',
    discos_barra: 'DISCOS',
    discos_maquina: 'DISCOS',
  };
  const labelModoCargaCorta: Record<TipoCarga, string> = {
    kg: 'KG',
    placas: 'PL',
    discos_barra: 'DB',
    discos_maquina: 'DM',
  };
  const labelModoReps: Record<'reps' | 'rango', string> = {
    reps: 'REPS',
    rango: 'RANGO',
  };
  const labelMetricaCardio: Record<ModoMetricaCardio, { titulo: string; sub: string }> = {
    velocidad: { titulo: 'VELOC.', sub: 'km/h' },
    distancia: { titulo: 'DIST.', sub: 'km' },
    nivel: { titulo: 'NIVEL', sub: 'resist. / incl.' },
    ritmo: { titulo: 'RITMO', sub: 'min/km' },
  };

  const toggleDropdown = (
    col: 'kg' | 'reps' | 'rir' | 'estado' | 'tiempo' | 'metricaCardio' | 'intensidad'
  ) => {
    vibrarBoton(8);
    setSelectorRirSerieIdx(null);
    setDropdownColumna((prev) => (prev === col ? null : col));
  };

  const seleccionarRirFila = (sIdx: number, opcion: { fallo?: boolean; rir?: string }) => {
    if (opcion.fallo) {
      vibrarFallo();
      onActualizarSerie(sIdx, {
        estado: 'fallo',
        tipo: 'fallo',
        rir: '0',
      });
    } else {
      vibrarBoton(10);
      onActualizarSerie(sIdx, {
        estado: 'normal',
        tipo: series[sIdx]?.tipo === 'calentamiento' ? 'calentamiento' : 'normal',
        rir: opcion.rir ?? '',
      });
    }
    setSelectorRirSerieIdx(null);
  };

  const esModoFalloActivo = serieEstado?.estado === 'fallo';

  const renderEstadoHeader = (compacto = false) => {
    const activo = dropdownColumna === 'estado';
    return (
      <Pressable
        style={[
          compacto ? styles.colEstadoUni : styles.colEstadoHeader,
          styles.headerColBtnStack,
          activo && styles.headerColBtnActivo,
        ]}
        onPress={() => toggleDropdown('estado')}
        hitSlop={HIT_SLOP_HEADER}
        accessibilityRole="button"
        accessibilityLabel="Opciones de estado de las series"
      >
        <View style={styles.headerColTop}>
          <Text style={[styles.headerCol, activo && styles.headerColTextActivo]}>ESTADO</Text>
          <Ionicons
            name={activo ? 'chevron-up' : 'chevron-down'}
            size={8}
            color={activo ? noir.mint : 'rgba(255,255,255,0.42)'}
          />
        </View>
        <Text style={styles.headerColSub}>✓ / ✕</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.tableCard}>
        {/* Encabezado de Columnas */}
        {esCardio ? (
          <View style={styles.headerRow}>
            <Text style={[styles.headerCol, styles.colSet]}>SPLIT</Text>
            <Text style={[styles.headerCol, styles.colPrevia]}>PREVIA</Text>

            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoTiempo !== 'min' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('tiempo')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Cambiar formato de tiempo del split"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoTiempo !== 'min' && styles.headerColTextActivo]}>
                  {modoTiempo === 'mmss' ? 'RELOJ' : 'TIEMPO'}
                </Text>
                <Ionicons
                  name={dropdownColumna === 'tiempo' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoTiempo !== 'min' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>{modoTiempo === 'mmss' ? 'mm:ss' : 'min / mm:ss'}</Text>
            </Pressable>

            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoMetricaCardio !== 'velocidad' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('metricaCardio')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Cambiar métrica secundaria de cardio"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoMetricaCardio !== 'velocidad' && styles.headerColTextActivo]}>
                  {labelMetricaCardio[modoMetricaCardio].titulo}
                </Text>
                <Ionicons
                  name={dropdownColumna === 'metricaCardio' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoMetricaCardio !== 'velocidad' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>{labelMetricaCardio[modoMetricaCardio].sub}</Text>
            </Pressable>

            <Pressable
              style={[styles.colRirHeader, styles.headerColBtnStack, dropdownColumna === 'intensidad' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('intensidad')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Opciones de intensidad o zona cardíaca"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, dropdownColumna === 'intensidad' && styles.headerColTextActivo]}>
                  INTENS.
                </Text>
                <Ionicons
                  name={dropdownColumna === 'intensidad' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={dropdownColumna === 'intensidad' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>zona / rpe</Text>
            </Pressable>

            {renderEstadoHeader(false)}
            <View style={styles.colMenuHeader} />
          </View>
        ) : esUnilateral ? (
          <View style={styles.headerRow}>
            <Text style={[styles.headerCol, styles.colSet]}>SET</Text>
            <Text style={[styles.headerCol, styles.colPreviaUni]}>PREVIA</Text>
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoKg !== 'kg' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('kg')}
              hitSlop={HIT_SLOP_HEADER}
              accessibilityRole="button"
              accessibilityLabel="Cambiar modo de carga"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoKg !== 'kg' && styles.headerColTextActivo]}>
                  {labelModoCargaCorta[modoKg]}-D
                </Text>
                <Ionicons
                  name={dropdownColumna === 'kg' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoKg !== 'kg' ? noir.mint : 'rgba(255,255,255,0.4)'}
                />
              </View>
            </Pressable>
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoReps !== 'reps' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('reps')}
              hitSlop={HIT_SLOP_HEADER}
              accessibilityRole="button"
              accessibilityLabel="Cambiar modo de repeticiones"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoReps !== 'reps' && styles.headerColTextActivo]}>
                  {modoReps === 'rango' ? 'RGO' : 'R'}-D
                </Text>
                <Ionicons
                  name={dropdownColumna === 'reps' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoReps !== 'reps' ? noir.mint : 'rgba(255,255,255,0.4)'}
                />
              </View>
            </Pressable>
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoKg !== 'kg' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('kg')}
              hitSlop={HIT_SLOP_HEADER}
              accessibilityRole="button"
              accessibilityLabel="Cambiar modo de carga"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoKg !== 'kg' && styles.headerColTextActivo]}>
                  {labelModoCargaCorta[modoKg]}-I
                </Text>
                <Ionicons
                  name={dropdownColumna === 'kg' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoKg !== 'kg' ? noir.mint : 'rgba(255,255,255,0.4)'}
                />
              </View>
            </Pressable>
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoReps !== 'reps' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('reps')}
              hitSlop={HIT_SLOP_HEADER}
              accessibilityRole="button"
              accessibilityLabel="Cambiar modo de repeticiones"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoReps !== 'reps' && styles.headerColTextActivo]}>
                  {modoReps === 'rango' ? 'RGO' : 'R'}-I
                </Text>
                <Ionicons
                  name={dropdownColumna === 'reps' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoReps !== 'reps' ? noir.mint : 'rgba(255,255,255,0.4)'}
                />
              </View>
            </Pressable>
            {renderEstadoHeader(true)}
            <View style={styles.colMenuHeader} />
          </View>
        ) : (
          <View style={styles.headerRow}>
            <Text style={[styles.headerCol, styles.colSet]}>SET</Text>
            <Text style={[styles.headerCol, styles.colPrevia]}>PREVIA</Text>

            {/* KG / Placas column header */}
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoKg !== 'kg' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('kg')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Cambiar entre kilogramos y placas"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoKg !== 'kg' && styles.headerColTextActivo]}>
                  {labelModoKg[modoKg]}
                </Text>
                <Ionicons
                  name={dropdownColumna === 'kg' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoKg !== 'kg' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>kg / placas</Text>
            </Pressable>

            {/* REPS / Rango objetivo column header */}
            <Pressable
              style={[styles.colInput, styles.headerColBtnStack, modoReps !== 'reps' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('reps')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Cambiar entre repeticiones y rango objetivo"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, modoReps !== 'reps' && styles.headerColTextActivo]}>
                  {labelModoReps[modoReps]}
                </Text>
                <Ionicons
                  name={dropdownColumna === 'reps' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={modoReps !== 'reps' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>reps / rango</Text>
            </Pressable>

            {/* RIR / Fallo column header */}
            <Pressable
              style={[styles.colRirHeader, styles.headerColBtnStack, dropdownColumna === 'rir' && styles.headerColBtnActivo]}
              onPress={() => toggleDropdown('rir')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Cambiar modo RIR o fallo muscular"
            >
              <View style={styles.headerColTop}>
                <Text style={[styles.headerCol, esModoFalloActivo && styles.headerColTextActivo]}>
                  RIR
                </Text>
                <Ionicons
                  name={dropdownColumna === 'rir' ? 'chevron-up' : 'chevron-down'}
                  size={8}
                  color={dropdownColumna === 'rir' ? noir.mint : 'rgba(255,255,255,0.42)'}
                />
              </View>
              <Text style={styles.headerColSub}>rir / fallo</Text>
            </Pressable>

            {renderEstadoHeader(false)}
            <View style={styles.colMenuHeader} />
          </View>
        )}

        {/* ── Dropdowns de columna ─────────────────────────────────────────────────── */}
        {dropdownColumna === 'tiempo' && (
          <View style={styles.colDropdown}>
            {([
              { modo: 'min' as const, label: 'Minutos (min)', sub: 'Entrada rápida de duración en minutos (ej. 15, 22.5)' },
              { modo: 'mmss' as const, label: 'Reloj (mm:ss)', sub: 'Formato cronómetro minutos:segundos (ej. 15:30)' },
            ]).map(({ modo, label, sub }) => (
              <Pressable
                key={modo}
                style={[styles.colDropdownItem, modoTiempo === modo && styles.colDropdownItemActivo]}
                onPress={() => {
                  vibrarBoton(10);
                  onCambiarModoTiempo?.(modo);
                  setDropdownColumna(null);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.colDropdownItemText, modoTiempo === modo && styles.colDropdownItemTextActivo]}>{label}</Text>
                  <Text style={styles.colDropdownItemSub}>{sub}</Text>
                </View>
                {modoTiempo === modo && <Ionicons name="checkmark" size={14} color={noir.mint} />}
              </Pressable>
            ))}
          </View>
        )}

        {dropdownColumna === 'metricaCardio' && (
          <View style={styles.colDropdown}>
            {([
              { modo: 'velocidad' as const, label: 'Velocidad (km/h)', sub: 'Ideal para cinta, stepmill, bici o elíptica' },
              { modo: 'distancia' as const, label: 'Distancia (km)', sub: 'Distancia recorrida en el split o bloque' },
              { modo: 'nivel' as const, label: 'Nivel / Inclinación', sub: 'Nivel de resistencia en escaladora, bici o pendiente' },
              { modo: 'ritmo' as const, label: 'Ritmo (min/km)', sub: 'Pace por kilómetro en carrera o remo' },
            ]).map(({ modo, label, sub }) => (
              <Pressable
                key={modo}
                style={[styles.colDropdownItem, modoMetricaCardio === modo && styles.colDropdownItemActivo]}
                onPress={() => {
                  vibrarBoton(10);
                  onCambiarModoMetricaCardio?.(modo);
                  setDropdownColumna(null);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.colDropdownItemText, modoMetricaCardio === modo && styles.colDropdownItemTextActivo]}>{label}</Text>
                  <Text style={styles.colDropdownItemSub}>{sub}</Text>
                </View>
                {modoMetricaCardio === modo && <Ionicons name="checkmark" size={14} color={noir.mint} />}
              </Pressable>
            ))}
          </View>
        )}

        {dropdownColumna === 'intensidad' && serieEstado && indiceEstado !== null && (
          <View style={styles.colDropdown}>
            <View style={styles.estadoDropdownHead}>
              <Text style={styles.estadoDropdownTitle}>
                INTENSIDAD · SPLIT {String(serieEstado.setNum).padStart(2, '0')}
              </Text>
              <Text style={styles.estadoDropdownSub}>
                Elige zona de esfuerzo cardíaco o introduce RPE (1–10)
              </Text>
            </View>
            {ZONAS_INTENSIDAD_CARDIO.map((zona) => {
              const activa = serieEstado.intensidad?.toUpperCase() === zona.codigo;
              return (
                <Pressable
                  key={zona.codigo}
                  style={[styles.colDropdownItem, activa && styles.colDropdownItemActivo]}
                  onPress={() => {
                    vibrarBoton(10);
                    onActualizarSerie(indiceEstado, { intensidad: zona.codigo });
                    setDropdownColumna(null);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.colDropdownItemText, { color: activa ? zona.color : noir.text }]}>
                      {zona.etiqueta}
                    </Text>
                    <Text style={styles.colDropdownItemSub}>{zona.descripcion}</Text>
                  </View>
                  {activa && <Ionicons name="checkmark" size={14} color={zona.color} />}
                </Pressable>
              );
            })}
            <View style={styles.colDropdownDivider} />
            <Pressable
              style={styles.colDropdownItem}
              onPress={() => {
                vibrarBoton(10);
                setDropdownColumna(null);
                onFocusCampo(indiceEstado, 'intensidad');
              }}
            >
              <Ionicons name="keypad-outline" size={15} color={noir.info} />
              <View style={{ flex: 1 }}>
                <Text style={styles.colDropdownItemText}>Introducir RPE numérico (1–10)</Text>
                <Text style={styles.colDropdownItemSub}>Escala de esfuerzo percibido con teclado</Text>
              </View>
            </Pressable>
          </View>
        )}

        {dropdownColumna === 'kg' && (
          <View style={styles.colDropdown}>
            {([
              { tipo: 'kg' as TipoCarga, label: 'kg', sub: 'Entrada directa en kilogramos' },
              { tipo: 'placas' as TipoCarga, label: 'placas', sub: 'Registro por placas (calcula equivalencia en kg)' },
            ] as const).map(({ tipo, label, sub }) => (
              <Pressable
                key={tipo}
                style={[styles.colDropdownItem, modoKg === tipo && styles.colDropdownItemActivo]}
                onPress={() => {
                  vibrarBoton(10);
                  onCambiarModoKg?.(tipo);
                  setDropdownColumna(null);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.colDropdownItemText, modoKg === tipo && styles.colDropdownItemTextActivo]}>{label}</Text>
                  <Text style={styles.colDropdownItemSub}>{sub}</Text>
                </View>
                {modoKg === tipo && <Ionicons name="checkmark" size={14} color={noir.mint} />}
              </Pressable>
            ))}
            {onConfigurarCarga && (
              <>
                <View style={styles.colDropdownDivider} />
                <Pressable
                  style={styles.colDropdownItem}
                  onPress={() => {
                    vibrarBoton(10);
                    setDropdownColumna(null);
                    onConfigurarCarga();
                  }}
                >
                  <Ionicons name="options-outline" size={15} color={noir.info} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.colDropdownItemText}>Configurar equivalencia de placas</Text>
                    <Text style={styles.colDropdownItemSub}>
                      {resumenEquipo || 'Define el peso por placa o equipo de máquina'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={13} color={noir.muted} />
                </Pressable>
              </>
            )}
          </View>
        )}

        {dropdownColumna === 'reps' && (
          <View style={styles.colDropdown}>
            {([
              { modo: 'reps' as const, label: 'reps', sub: 'Número de repeticiones realizadas' },
              { modo: 'rango' as const, label: 'rango objetivo', sub: 'Ej. 8–12 · define mínimo y máximo objetivo' },
            ]).map(({ modo, label, sub }) => (
              <Pressable
                key={modo}
                style={[styles.colDropdownItem, modoReps === modo && styles.colDropdownItemActivo]}
                onPress={() => {
                  vibrarBoton(10);
                  onCambiarModoReps?.(modo);
                  setDropdownColumna(null);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.colDropdownItemText, modoReps === modo && styles.colDropdownItemTextActivo]}>{label}</Text>
                  <Text style={styles.colDropdownItemSub}>{sub}</Text>
                </View>
                {modoReps === modo && <Ionicons name="checkmark" size={14} color={noir.mint} />}
              </Pressable>
            ))}
          </View>
        )}

        {dropdownColumna === 'rir' && serieEstado && indiceEstado !== null && (
          <View style={styles.colDropdown}>
            <View style={styles.estadoDropdownHead}>
              <Text style={styles.estadoDropdownTitle}>
                RIR / FALLO · SERIE {String(serieEstado.setNum).padStart(2, '0')}
              </Text>
              <Text style={styles.estadoDropdownSub}>
                El fallo muscular pertenece a la escala RIR (RIR 0)
              </Text>
            </View>
            <Pressable
              style={[
                styles.colDropdownItem,
                serieEstado.estado !== 'fallo' && styles.colDropdownItemActivo,
              ]}
              onPress={() => {
                vibrarBoton(10);
                onActualizarSerie(indiceEstado, {
                  estado: 'normal',
                  tipo: serieEstado.tipo === 'calentamiento' ? 'calentamiento' : 'normal',
                });
                setDropdownColumna(null);
                onFocusCampo(indiceEstado, 'rir');
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.colDropdownItemText, serieEstado.estado !== 'fallo' && styles.colDropdownItemTextActivo]}>
                  rir
                </Text>
                <Text style={styles.colDropdownItemSub}>
                  Repeticiones en reserva (ej. 1, 1-2, 2, 3)
                </Text>
              </View>
              {serieEstado.estado !== 'fallo' && (
                <Ionicons name="checkmark" size={14} color={noir.mint} />
              )}
            </Pressable>
            <Pressable
              style={[
                styles.colDropdownItem,
                serieEstado.estado === 'fallo' && styles.colDropdownItemActivoFallo,
              ]}
              onPress={() => {
                vibrarBoton(10);
                aplicarEstadoSerie({ estado: 'fallo', tipo: 'fallo', rir: '0' });
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.colDropdownItemText, serieEstado.estado === 'fallo' && styles.colDropdownItemTextActivo]}>
                  fallo
                </Text>
                <Text style={styles.colDropdownItemSub}>
                  Llevar la serie al fallo muscular (RIR 0)
                </Text>
              </View>
              {serieEstado.estado === 'fallo' && (
                <Ionicons name="checkmark" size={14} color={noir.champagne} />
              )}
            </Pressable>
          </View>
        )}

        {dropdownColumna === 'estado' && serieEstado && (
          <View style={styles.colDropdown}>
            <View style={styles.estadoDropdownHead}>
              <Text style={styles.estadoDropdownTitle}>
                ESTADO · {esCardio ? 'SPLIT' : 'SERIE'} {String(serieEstado.setNum).padStart(2, '0')}
              </Text>
              <Text style={styles.estadoDropdownSub}>
                {serieEstado.estado === 'no_hecha'
                  ? 'No hecha (✕)'
                  : serieEstado.completado
                  ? esCardio ? 'Completado (✓)' : 'Completada (✓)'
                  : 'Pendiente'}
              </Text>
            </View>
            <Pressable
              style={[
                styles.colDropdownItem,
                serieEstado.completado && styles.colDropdownItemActivo,
              ]}
              onPress={() => {
                vibrarBoton(10);
                aplicarEstadoSerie({
                  completado: true,
                  estado: serieEstado.estado === 'no_hecha' ? 'normal' : serieEstado.estado,
                });
              }}
            >
              <Ionicons name="checkmark-circle" size={15} color={noir.mint} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.colDropdownItemText, serieEstado.completado && styles.colDropdownItemTextActivo]}>
                  {esCardio ? 'Completado (✓)' : 'Completada (✓)'}
                </Text>
                <Text style={styles.colDropdownItemSub}>
                  {esCardio
                    ? 'Registra el split como realizado en la sesión'
                    : 'Registra la serie como realizada en la sesión'}
                </Text>
              </View>
              {serieEstado.completado && (
                <Ionicons name="checkmark" size={14} color={noir.mint} />
              )}
            </Pressable>
            <Pressable
              style={[
                styles.colDropdownItem,
                serieEstado.estado === 'no_hecha' && styles.colDropdownItemActivoNoHecha,
              ]}
              onPress={() => {
                vibrarBoton(10);
                const esNoHecha = serieEstado.estado === 'no_hecha';
                aplicarEstadoSerie({
                  completado: false,
                  estado: esNoHecha ? 'normal' : 'no_hecha',
                });
              }}
            >
              <Ionicons name="close-circle" size={15} color="#F87171" />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.colDropdownItemText,
                    serieEstado.estado === 'no_hecha' && styles.colDropdownItemTextActivo,
                  ]}
                >
                  {serieEstado.estado === 'no_hecha' ? 'Volver a pendiente' : 'No hecha (✕)'}
                </Text>
                <Text style={styles.colDropdownItemSub}>
                  {serieEstado.estado === 'no_hecha'
                    ? 'Mantiene la serie abierta para completarla después'
                    : 'No suma al entrenamiento; puedes cambiarlo después'}
                </Text>
              </View>
              {serieEstado.estado === 'no_hecha' && (
                <Ionicons name="checkmark" size={14} color={noir.mint} />
              )}
            </Pressable>
            {series.length > 1 && (
              <>
                <View style={styles.colDropdownDivider} />
                <Pressable
                  style={styles.colDropdownItem}
                  onPress={() => {
                    vibrarBoton(10);
                    aplicarEstadoATodas(true);
                  }}
                >
                  <Ionicons name="checkmark-done" size={15} color={noir.info} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.colDropdownItemText}>
                      {esCardio ? 'Completar todos los splits' : 'Completar todas las series'}
                    </Text>
                    <Text style={styles.colDropdownItemSub}>Marca ✓ en todas las filas del ejercicio</Text>
                  </View>
                </Pressable>
              </>
            )}
          </View>
        )}

        {/* Filas de Series */}
        <View style={styles.seriesList}>
          {series.map((s, sIdx) => {
            const esFocusKg = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'kg' && focusCampoActivo?.dropIdx === undefined;
            const esFocusReps = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'reps' && focusCampoActivo?.dropIdx === undefined;
            const esFocusParciales = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'parciales' && focusCampoActivo?.dropIdx === undefined;
            const esFocusRir = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'rir' && focusCampoActivo?.dropIdx === undefined;
            const esFocusPesoI = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'pesoI' && focusCampoActivo?.dropIdx === undefined;
            const esFocusRepsI = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'repsI' && focusCampoActivo?.dropIdx === undefined;
            const esFocusTiempo = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'tiempo' && focusCampoActivo?.dropIdx === undefined;
            const esFocusMetricaCardio = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'metricaCardio' && focusCampoActivo?.dropIdx === undefined;
            const esFocusIntensidad = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'intensidad' && focusCampoActivo?.dropIdx === undefined;
            const zonaIntensidad = esCardio ? obtenerZonaIntensidad(s.intensidad) : null;
            const intensidadLabel = s.intensidad
              ? formatearIntensidadCardio(s.intensidad, true)
              : 'Zona —';
            const valorMetricaCardioActual =
              modoMetricaCardio === 'velocidad'
                ? s.velocidad || ''
                : modoMetricaCardio === 'distancia'
                ? s.distancia || ''
                : modoMetricaCardio === 'nivel'
                ? s.nivelCardio || ''
                : s.ritmo || '';
            const filaEnfocada = focusCampoActivo?.sIdx === sIdx;
            const esObjetivo = primeraIncompleta === sIdx;
            const tieneParciales = Boolean(s.repsParciales && s.repsParciales > 0);
            const repsIDisplay = s.repsI !== undefined && s.repsI !== '' ? s.repsI : s.reps;
            const esDiscosCarga =
              s.carga?.tipo === 'discos_barra' || s.carga?.tipo === 'discos_maquina';
            const esDiscosCargaI =
              s.cargaI?.tipo === 'discos_barra' || s.cargaI?.tipo === 'discos_maquina';
            const detalleCarga = esDiscosCarga ? formatearDetalleCarga(s.carga) : '';
            const detalleCargaI = esDiscosCargaI ? formatearDetalleCarga(s.cargaI) : '';
            const mostrarDetalleCarga = Boolean(detalleCarga || detalleCargaI);
            const objetivoVisible = s.repsMin
              ? `${s.repsMin}${s.repsMax && s.repsMax !== s.repsMin ? `–${s.repsMax}` : ''}`
              : '';
            const rangoVisible = modoReps === 'rango' && objetivoVisible ? objetivoVisible : '';
            const estadoReps = objetivoVisible
              ? estadoRangoRepeticiones(s.reps || repsIDisplay || '', s.repsMin, s.repsMax)
              : null;
            const repsSobreObjetivo = estadoReps === 'sobre' && s.estado !== 'fallo';
            const esFallo = s.estado === 'fallo';
            const rirLabel = esFallo
              ? 'Fallo'
              : s.rir !== undefined && s.rir !== ''
              ? `RIR ${s.rir}`
              : 'RIR —';
            const selectorRirAbierto = selectorRirSerieIdx === sIdx;

            // Valores lado izquierdo: si están vacíos se muestra el mismo valor que el lado derecho
            const pesoIDisplay = s.pesoI !== undefined && s.pesoI !== '' ? s.pesoI : s.peso;
            const placasD = s.carga?.tipo === 'placas' ? s.carga.placas || 0 : 0;
            const placasIExplicita = s.cargaI?.tipo === 'placas' ? s.cargaI.placas || 0 : 0;
            const placasI =
              placasIExplicita > 0
                ? placasIExplicita
                : !s.pesoI && (!s.cargaI || s.cargaI.tipo === 'placas')
                ? placasD
                : 0;
            const cargaDDisplay =
              modoKg === 'placas' ? `${Math.max(0, Math.floor(placasD))} pl` : s.peso || '0';
            const cargaIDisplay =
              modoKg === 'placas' ? `${Math.max(0, Math.floor(placasI))} pl` : pesoIDisplay || '0';
            const cargaBilateralDisplay =
              modoKg === 'placas'
                ? `${Math.max(0, Math.floor(placasD))} pl`
                : s.peso ||
                  (modoKg === 'discos_barra' || modoKg === 'discos_maquina' ? '—' : '0');

            return (
              <View key={s.id || `set-${sIdx}`} style={styles.serieBlock}>
                {/* Fila Principal de la Serie */}
                <View
                  ref={filaEnfocada && focusCampoActivo?.dropIdx === undefined ? registrarNodoFoco : undefined}
                  style={[
                    styles.serieRow,
                    s.completado && s.estado !== 'no_hecha' && styles.serieRowCompletada,
                    s.estado === 'no_hecha' && styles.serieRowNoHecha,
                  ]}
                >
                  {/* SET NUM */}
                  <Pressable
                    onLongPress={() => abrirMenu(sIdx)}
                    delayLongPress={330}
                    accessibilityRole="button"
                    accessibilityLabel={`Opciones de serie ${s.setNum}`}
                    style={[
                      styles.setNumBadge,
                      s.completado && styles.setNumBadgeDone,
                      s.tipo === 'calentamiento' && styles.setNumWarmup,
                      s.tipo === 'intervalo' && styles.setNumIntervalo,
                      s.estado === 'no_hecha' && styles.setNumBadgeNoHecha,
                    ]}
                  >
                    <Text
                      style={[
                        styles.setNumText,
                        s.completado && styles.setNumTextDone,
                        s.tipo === 'calentamiento' && styles.setNumTextWarmup,
                        s.tipo === 'intervalo' && styles.setNumTextIntervalo,
                      ]}
                    >
                      {s.tipo === 'calentamiento'
                        ? 'W'
                        : s.tipo === 'intervalo'
                        ? 'INT'
                        : String(s.setNum).padStart(2, '0')}
                    </Text>
                  </Pressable>

                  {/* CARGA PREVIA */}
                  <View style={!esCardio && esUnilateral ? styles.colPreviaUniBox : styles.colPreviaBox}>
                    {s.previa ? (
                      <Text style={styles.colPreviaText} numberOfLines={2}>
                        {s.previa}
                      </Text>
                    ) : cargandoPrevia ? (
                      <SkeletonPrevia />
                    ) : (
                      <Text style={styles.colPreviaEmpty}>—</Text>
                    )}
                  </View>

                  {esCardio ? (
                    <>
                      {/* INPUT TIEMPO CARDIO */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'tiempo')}
                        style={[styles.inputBox, esFocusTiempo && styles.inputBoxActivo]}
                        accessibilityRole="button"
                        accessibilityLabel={`Tiempo del split ${s.setNum}`}
                      >
                        <Text
                          style={[
                            styles.inputText,
                            !s.tiempoCardio && styles.inputPlaceholder,
                            esFocusTiempo && styles.inputTextActivo,
                          ]}
                          numberOfLines={1}
                        >
                          {s.tiempoCardio
                            ? formatearDuracionCeldaCardio(s.tiempoCardio, modoTiempo)
                            : '0'}
                        </Text>
                      </Pressable>

                      {/* INPUT MÉTRICA CARDIO (Velocidad / Distancia / Nivel / Ritmo) */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'metricaCardio')}
                        style={[styles.inputBox, esFocusMetricaCardio && styles.inputBoxActivo]}
                        accessibilityRole="button"
                        accessibilityLabel={`${labelMetricaCardio[modoMetricaCardio].titulo} del split ${s.setNum}`}
                      >
                        <Text
                          style={[
                            styles.inputText,
                            !valorMetricaCardioActual && styles.inputPlaceholder,
                            esFocusMetricaCardio && styles.inputTextActivo,
                          ]}
                          numberOfLines={1}
                        >
                          {valorMetricaCardioActual
                            ? modoMetricaCardio === 'nivel'
                              ? `Nv ${valorMetricaCardioActual}`
                              : valorMetricaCardioActual
                            : '0'}
                        </Text>
                      </Pressable>

                      {/* PILL INTENSIDAD / ZONA DESPLEGABLE */}
                      <Pressable
                        onPress={() => {
                          vibrarBoton(10);
                          setDropdownColumna(null);
                          setSelectorRirSerieIdx((prev) => (prev === sIdx ? null : sIdx));
                        }}
                        style={[
                          styles.rirPillBtn,
                          (esFocusIntensidad || selectorRirAbierto) && styles.rirBoxActivo,
                          zonaIntensidad && {
                            backgroundColor: `${zonaIntensidad.color}18`,
                            borderColor: `${zonaIntensidad.color}55`,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Seleccionar intensidad para split ${s.setNum}`}
                      >
                        <Text
                          style={[
                            styles.rirPillText,
                            !s.intensidad && styles.rirPlaceholder,
                            (esFocusIntensidad || selectorRirAbierto) && styles.rirTextActivo,
                            zonaIntensidad && { color: zonaIntensidad.color },
                          ]}
                          numberOfLines={1}
                        >
                          {intensidadLabel}
                        </Text>
                        <Ionicons
                          name={selectorRirAbierto ? 'chevron-up' : 'chevron-down'}
                          size={10}
                          color={zonaIntensidad ? zonaIntensidad.color : 'rgba(255, 255, 255, 0.55)'}
                        />
                      </Pressable>
                    </>
                  ) : esUnilateral ? (
                    // Modo Unilateral: KG-D, REPS-D, KG-I, REPS-I
                    <>
                      {/* INPUT KG DERECHO */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'kg')}
                        style={[styles.inputBox, esFocusKg && styles.inputBoxActivo]}
                      >
                        <Text style={[styles.inputText, !s.peso && !s.carga?.placas && styles.inputPlaceholder, esFocusKg && styles.inputTextActivo]}>
                          {cargaDDisplay}
                        </Text>
                      </Pressable>

                      {/* INPUT REPS DERECHO */}
                      <View style={[styles.inputBox, styles.inputBoxRepsGroup, esFocusReps && styles.inputBoxActivo]}>
                        <Pressable onPress={() => onFocusCampo(sIdx, 'reps')} style={styles.repsTouchArea} hitSlop={2}>
                          <Text style={[styles.inputText, !s.reps && styles.inputPlaceholder, esFocusReps && styles.inputTextActivo, estadoReps === 'en_rango' && styles.repsEnRango, estadoReps === 'bajo' && styles.repsBajoRango, repsSobreObjetivo && styles.repsSobreRango]}>
                            {s.reps || rangoVisible || '0'}
                          </Text>
                        </Pressable>
                        {tieneParciales && (
                          <Pressable
                            onPress={() => onFocusCampo(sIdx, 'parciales')}
                            style={({ pressed }) => [styles.parcialesBadgeTouch, esFocusParciales && styles.parcialesBadgeTouchActivo, pressed && { opacity: 0.7 }]}
                            hitSlop={5}
                          >
                            <Text style={[styles.parcialesTag, esFocusParciales && styles.parcialesTagActivo]}>
                              +{s.repsParciales}p
                            </Text>
                          </Pressable>
                        )}
                      </View>

                      {/* INPUT KG IZQUIERDO */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'pesoI')}
                        style={[styles.inputBox, esFocusPesoI && styles.inputBoxActivo, styles.inputBoxUnilateralI]}
                      >
                        <Text style={[styles.inputText, !s.pesoI && !s.cargaI?.placas && styles.inputPlaceholder, esFocusPesoI && styles.inputTextActivo]}>
                          {cargaIDisplay}
                        </Text>
                      </Pressable>

                      {/* INPUT REPS IZQUIERDO */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'repsI')}
                        style={[styles.inputBox, esFocusRepsI && styles.inputBoxActivo, styles.inputBoxUnilateralI]}
                      >
                        <Text style={[styles.inputText, !s.repsI && styles.inputPlaceholder, esFocusRepsI && styles.inputTextActivo]}>
                          {repsIDisplay || rangoVisible || '0'}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    // Modo Bilateral: KG, REPS (+ Objetivo), RIR/Fallo
                    <>
                      {/* INPUT KG / PLACAS */}
                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'kg')}
                        style={[styles.inputBox, esFocusKg && styles.inputBoxActivo]}
                      >
                        <Text
                          style={[
                            styles.inputText,
                            !s.peso && !s.carga?.placas && styles.inputPlaceholder,
                            esFocusKg && styles.inputTextActivo,
                          ]}
                        >
                          {cargaBilateralDisplay}
                        </Text>
                      </Pressable>

                      {/* INPUT REPS + OBJETIVO */}
                      <View style={styles.repsColWrap}>
                        <View
                          style={[
                            styles.inputBox,
                            styles.inputBoxRepsGroup,
                            (esFocusReps || esFocusParciales) && styles.inputBoxActivo,
                            esFocusParciales && styles.inputBoxParcialesActivo,
                          ]}
                        >
                          <Pressable
                            onPress={() => onFocusCampo(sIdx, 'reps')}
                            style={styles.repsTouchArea}
                            hitSlop={2}
                          >
                            <Text
                              style={[
                                styles.inputText,
                                !s.reps && styles.inputPlaceholder,
                                esFocusReps && styles.inputTextActivo,
                                estadoReps === 'en_rango' && styles.repsEnRango,
                                estadoReps === 'bajo' && styles.repsBajoRango,
                                repsSobreObjetivo && styles.repsSobreRango,
                              ]}
                            >
                              {s.reps || rangoVisible || '0'}
                            </Text>
                          </Pressable>

                          {tieneParciales && (
                            <Pressable
                              onPress={() => onFocusCampo(sIdx, 'parciales')}
                              style={({ pressed }) => [
                                styles.parcialesBadgeTouch,
                                esFocusParciales && styles.parcialesBadgeTouchActivo,
                                pressed && { opacity: 0.7 },
                              ]}
                              hitSlop={5}
                            >
                              <Text
                                style={[
                                  styles.parcialesTag,
                                  esFocusParciales && styles.parcialesTagActivo,
                                ]}
                              >
                                +{s.repsParciales}p
                              </Text>
                            </Pressable>
                          )}
                        </View>
                        {Boolean(objetivoVisible) && (
                          <Text
                            style={[
                              styles.repsObjetivoSub,
                              estadoReps === 'en_rango' && styles.repsEnRango,
                              estadoReps === 'bajo' && styles.repsBajoRango,
                              repsSobreObjetivo && styles.repsSobreRango,
                            ]}
                            numberOfLines={1}
                          >
                            Objetivo: {objetivoVisible}
                          </Text>
                        )}
                      </View>

                      {/* PILL RIR / FALLO DESPLEGABLE POR SERIE */}
                      <Pressable
                        onPress={() => {
                          vibrarBoton(10);
                          setDropdownColumna(null);
                          setSelectorRirSerieIdx((prev) => (prev === sIdx ? null : sIdx));
                        }}
                        style={[
                          styles.rirPillBtn,
                          (esFocusRir || selectorRirAbierto) && styles.rirBoxActivo,
                          esFallo && styles.rirPillBtnFallo,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Seleccionar RIR o fallo para serie ${s.setNum}`}
                      >
                        <Text
                          style={[
                            styles.rirPillText,
                            !s.rir && !esFallo && styles.rirPlaceholder,
                            (esFocusRir || selectorRirAbierto) && styles.rirTextActivo,
                            esFallo && styles.rirPillTextFallo,
                          ]}
                          numberOfLines={1}
                        >
                          {rirLabel}
                        </Text>
                        <Ionicons
                          name={selectorRirAbierto ? 'chevron-up' : 'chevron-down'}
                          size={10}
                          color={esFallo ? noir.champagne : 'rgba(255, 255, 255, 0.55)'}
                        />
                      </Pressable>
                    </>
                  )}

                  {/* BOTONES ESTADO ✓ / ✕ */}
                  <View style={!esCardio && esUnilateral ? styles.estadoActionsUni : styles.estadoActions}>
                    <Pressable
                      onPress={() => {
                        if (!s.completado) vibrarExito();
                        else vibrarBoton(10);
                        onToggleCompletado(sIdx);
                      }}
                      style={[
                        styles.estadoBtn,
                        s.completado && s.estado !== 'no_hecha'
                          ? styles.estadoBtnDoneActive
                          : styles.estadoBtnDoneIdle,
                      ]}
                      hitSlop={HIT_SLOP_ESTADO}
                      accessibilityRole="button"
                      accessibilityLabel={`Marcar serie ${s.setNum} como completada`}
                    >
                      <Ionicons
                        name="checkmark"
                        size={13}
                        color={s.completado && s.estado !== 'no_hecha' ? '#FFFFFF' : 'rgba(63, 242, 176, 0.72)'}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        vibrarBoton(10);
                        const esNoHecha = s.estado === 'no_hecha';
                        onActualizarSerie(sIdx, {
                          completado: false,
                          estado: esNoHecha ? 'normal' : 'no_hecha',
                        });
                      }}
                      style={[
                        styles.estadoBtn,
                        s.estado === 'no_hecha' ? styles.estadoBtnPendActive : styles.estadoBtnPendIdle,
                      ]}
                      hitSlop={HIT_SLOP_ESTADO}
                      accessibilityRole="button"
                      accessibilityLabel={
                        s.estado === 'no_hecha'
                          ? `Marcar serie ${s.setNum} como pendiente`
                          : `Marcar serie ${s.setNum} como no hecha`
                      }
                    >
                      <Ionicons
                        name="close"
                        size={13}
                        color={s.estado === 'no_hecha' ? '#FFFFFF' : 'rgba(248, 113, 113, 0.6)'}
                      />
                    </Pressable>
                  </View>

                  {/* BOTÓN MENÚ ⋯ */}
                  <Pressable
                    onPress={() => abrirMenu(sIdx)}
                    style={styles.menuButton}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={14}
                      color="rgba(255, 255, 255, 0.48)"
                    />
                  </Pressable>
                  {s.estado === 'no_hecha' && <View pointerEvents="none" style={styles.serieStrike} />}
                </View>

                {/* Selector inline rápido de Intensidad / Zona (Cardio) o RIR / Fallo (Fuerza) */}
                {selectorRirAbierto && esCardio && (
                  <View style={styles.rirPickerRow}>
                    {ZONAS_INTENSIDAD_CARDIO.map((zona) => {
                      const seleccionada = s.intensidad?.toUpperCase() === zona.codigo;
                      return (
                        <Pressable
                          key={zona.codigo}
                          onPress={() => {
                            vibrarBoton(10);
                            onActualizarSerie(sIdx, { intensidad: zona.codigo });
                            setSelectorRirSerieIdx(null);
                          }}
                          style={[
                            styles.rirChipOption,
                            seleccionada && {
                              backgroundColor: `${zona.color}24`,
                              borderColor: zona.color,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.rirChipOptionText,
                              { color: seleccionada ? zona.color : noir.platinum },
                            ]}
                          >
                            {zona.etiqueta}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => {
                        setSelectorRirSerieIdx(null);
                        onFocusCampo(sIdx, 'intensidad');
                      }}
                      style={styles.rirChipOption}
                    >
                      <Ionicons name="keypad-outline" size={11} color={noir.info} />
                      <Text style={[styles.rirChipOptionText, { color: noir.info }]}>RPE</Text>
                    </Pressable>
                  </View>
                )}
                {selectorRirAbierto && !esCardio && (
                  <View style={styles.rirPickerRow}>
                    <Pressable
                      onPress={() => seleccionarRirFila(sIdx, { fallo: true })}
                      style={[styles.rirChipOption, esFallo && styles.rirChipOptionFalloActivo]}
                    >
                      <Ionicons
                        name="flame"
                        size={11}
                        color={esFallo ? '#1B1103' : noir.champagne}
                      />
                      <Text
                        style={[
                          styles.rirChipOptionText,
                          { color: esFallo ? '#1B1103' : noir.champagne },
                        ]}
                      >
                        Fallo
                      </Text>
                    </Pressable>
                    {['0', '1', '1-2', '2', '3', '4'].map((val) => {
                      const seleccionado = !esFallo && s.rir === val;
                      return (
                        <Pressable
                          key={val}
                          onPress={() => seleccionarRirFila(sIdx, { rir: val })}
                          style={[
                            styles.rirChipOption,
                            seleccionado && styles.rirChipOptionActivo,
                          ]}
                        >
                          <Text
                            style={[
                              styles.rirChipOptionText,
                              seleccionado && styles.rirChipOptionTextActivo,
                            ]}
                          >
                            RIR {val}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => {
                        setSelectorRirSerieIdx(null);
                        onActualizarSerie(sIdx, { estado: 'normal' });
                        onFocusCampo(sIdx, 'rir');
                      }}
                      style={styles.rirChipOption}
                    >
                      <Ionicons name="keypad-outline" size={11} color={noir.info} />
                      <Text style={[styles.rirChipOptionText, { color: noir.info }]}>Otro</Text>
                    </Pressable>
                  </View>
                )}

                {(s.esRestPause ||
                  esUnilateral ||
                  s.estado === 'no_hecha' ||
                  (s.completado && Boolean(s.insignia)) ||
                  (modoReps === 'rango' && esObjetivo && !objetivoVisible) ||
                  (modoReps === 'rango' && sugerirSubirCarga && sIdx === indiceUltimaTrabajada)) && (
                  <View style={styles.serieMetaRow}>
                    {s.completado && s.insignia && (
                      <Animated.View
                        entering={FadeIn.duration(180)}
                        style={[
                          styles.serieEstadoBadge,
                          s.insignia.tipo === 'pr' ? styles.insigniaPR : styles.insigniaSobrecarga,
                        ]}
                      >
                        <Ionicons
                          name={s.insignia.tipo === 'pr' ? 'trophy' : 'flame'}
                          size={9}
                          color={s.insignia.tipo === 'pr' ? noir.champagne : noir.mint}
                        />
                        <Text
                          style={[
                            styles.serieEstadoText,
                            { color: s.insignia.tipo === 'pr' ? noir.champagne : noir.mint },
                          ]}
                        >
                          {s.insignia.texto}
                        </Text>
                      </Animated.View>
                    )}
                    {esUnilateral && (
                      <Pressable
                        onPress={() => {
                          vibrarBoton(10);
                          setSelectorRirSerieIdx((prev) => (prev === sIdx ? null : sIdx));
                        }}
                        style={[
                          styles.serieEstadoBadge,
                          esFallo ? styles.serieFalloBadge : styles.serieRirUniBadge,
                        ]}
                        hitSlop={4}
                      >
                        {esFallo && <Ionicons name="flame" size={9} color={noir.champagne} />}
                        <Text
                          style={[
                            styles.serieEstadoText,
                            { color: esFallo ? noir.champagne : noir.platinum },
                          ]}
                        >
                          {rirLabel}
                        </Text>
                        <Ionicons
                          name={selectorRirAbierto ? 'chevron-up' : 'chevron-down'}
                          size={8}
                          color={esFallo ? noir.champagne : noir.muted}
                        />
                      </Pressable>
                    )}
                    {s.estado === 'no_hecha' && (
                      <View style={[styles.serieEstadoBadge, styles.serieNoHechaBadge]}>
                        <Text style={[styles.serieEstadoText, { color: noir.muted }]}>NO HECHA</Text>
                      </View>
                    )}
                    {s.esRestPause && (
                      <View style={[styles.serieEstadoBadge, styles.serieRestPauseBadge]}>
                        <Text style={[styles.serieEstadoText, { color: noir.info }]}>REST-PAUSE</Text>
                      </View>
                    )}
                    {modoReps === 'rango' && esObjetivo && !objetivoVisible && (
                      <Pressable onPress={() => onFocusCampo(sIdx, 'reps')} hitSlop={4}>
                        <Text style={styles.rangoFeedback}>Define el rango en el teclado</Text>
                      </Pressable>
                    )}
                    {esUnilateral && Boolean(objetivoVisible) && (
                      <Text
                        style={[
                          styles.rangoFeedback,
                          estadoReps === 'en_rango' && styles.repsEnRango,
                          estadoReps === 'bajo' && styles.repsBajoRango,
                          repsSobreObjetivo && styles.repsSobreRango,
                        ]}
                      >
                        Objetivo: {objetivoVisible} reps
                      </Text>
                    )}
                    {modoReps === 'rango' && sugerirSubirCarga && sIdx === indiceUltimaTrabajada && (
                      <Text style={[styles.rangoFeedback, styles.repsEnRango]}>Todas al máximo · sube carga</Text>
                    )}
                  </View>
                )}

                {mostrarDetalleCarga && (
                  <Text style={styles.cargaDetalle}>
                    {detalleCarga && `${detalleCarga}${s.peso ? ` · ${s.peso} kg` : ''}`}
                    {detalleCarga && detalleCargaI ? ' · ' : ''}
                    {detalleCargaI && `I: ${detalleCargaI}${(s.pesoI || s.peso) ? ` · ${s.pesoI || s.peso} kg` : ''}`}
                  </Text>
                )}

                {/* Subfilas de Drop Sets subordinadas */}
                {s.drops && s.drops.map((drop, dIdx) => {
                  const esFocusDropKg = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'kg' && focusCampoActivo?.dropIdx === dIdx;
                  const esFocusDropReps = focusCampoActivo?.sIdx === sIdx && focusCampoActivo?.campo === 'reps' && focusCampoActivo?.dropIdx === dIdx;

                  return (
                    <View
                      key={`drop-${dIdx}`}
                      ref={esFocusDropKg || esFocusDropReps ? registrarNodoFoco : undefined}
                      style={styles.dropRow}
                    >
                      <View style={styles.dropBadge}>
                        <Text style={styles.dropBadgeText}>D{dIdx + 1}</Text>
                      </View>

                      <Text style={styles.colPreviaText}>↓ Drop kg</Text>

                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'kg', dIdx)}
                        style={[styles.inputBox, styles.inputBoxDrop, esFocusDropKg && styles.inputBoxActivo]}
                      >
                        <Text
                          style={[
                            styles.inputText,
                            !drop.peso && styles.inputPlaceholder,
                            esFocusDropKg && styles.inputTextActivo,
                          ]}
                        >
                          {drop.peso || '0'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => onFocusCampo(sIdx, 'reps', dIdx)}
                        style={[styles.inputBox, styles.inputBoxDrop, esFocusDropReps && styles.inputBoxActivo]}
                      >
                        <Text
                          style={[
                            styles.inputText,
                            !drop.reps && styles.inputPlaceholder,
                            esFocusDropReps && styles.inputTextActivo,
                          ]}
                        >
                          {drop.reps || '0'}
                        </Text>
                      </Pressable>

                      <View style={styles.rirBox}>
                        <Text style={styles.rirText}>0</Text>
                      </View>

                      <Pressable
                        onPress={() => onToggleCompletado(sIdx, dIdx)}
                        style={[
                          styles.checkButton,
                          styles.checkButtonDrop,
                          drop.completado && styles.checkButtonActive,
                        ]}
                        hitSlop={6}
                      >
                        <Ionicons
                          name={drop.completado ? 'checkmark' : 'checkmark-outline'}
                          size={13}
                          color={drop.completado ? '#06120D' : 'rgba(255, 255, 255, 0.4)'}
                        />
                      </Pressable>

                      <Pressable
                        onPress={() => handleEliminarDrop(sIdx, dIdx)}
                        style={styles.dropDeleteButton}
                        hitSlop={6}
                        accessibilityLabel={`Eliminar drop ${dIdx + 1}`}
                      >
                        <Ionicons name="close" size={13} color="rgba(255, 255, 255, 0.45)" />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>

        {/* Añadir serie / split: acción secundaria de cristal, sin competir con el dock */}
        <Pressable
          onPress={() => {
            vibrarBoton(12);
            onAnadirSerie();
          }}
          style={({ pressed }) => [
            styles.addSerieButton,
            pressed && styles.addSerieButtonPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={esCardio ? 'Añadir split' : 'Añadir serie'}
        >
          <Ionicons name="add" size={14} color={noir.info} />
          <Text style={styles.addSerieText}>{esCardio ? 'Añadir split' : 'Añadir serie'}</Text>
        </Pressable>
      </View>

      {/* Menú Contextual Desplegable para la Serie */}
      <Modal
        visible={menuSerieIdx !== null}
        animationType="fade"
        transparent
        onRequestClose={cerrarMenu}
      >
        <Pressable style={styles.modalBackdrop} onPress={cerrarMenu}>
          <Pressable
            style={styles.menuSheet}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.menuHandle} />
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.menuScrollContent}
            >
              <View style={styles.menuHeader}>
                <Text style={styles.menuKicker}>
                  {esCardio ? 'SPLIT' : 'SERIE'} {String(serieSeleccionada?.setNum || 0).padStart(2, '0')}
                </Text>
                <Text style={styles.menuTitle}>
                  {esCardio ? 'Opciones del split' : 'Opciones de la serie'}
                </Text>
                {Boolean(nombreEjercicio) && (
                  <Text style={styles.menuSubtitle} numberOfLines={1}>
                    {nombreEjercicio}
                  </Text>
                )}
              </View>

              {esCardio ? (
                <>
                  <Text style={styles.menuSectionLabel}>TIPO DE SPLIT</Text>
                  <Pressable
                    style={({ pressed }) => [styles.menuOption, pressed && { opacity: 0.72 }]}
                    onPress={handleToggleIntervalo}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.menuOptionText}>
                        {serieSeleccionada?.tipo === 'intervalo'
                          ? 'Quitar marca de intervalo / sprint (INT)'
                          : 'Intervalo / Sprint (INT)'}
                      </Text>
                      <Text style={styles.menuOptionSub}>
                        {serieSeleccionada?.tipo === 'intervalo'
                          ? 'Vuelve a bloque continuo estándar'
                          : 'Destaca este split como intervalo o sprint de alta exigencia'}
                      </Text>
                    </View>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.menuSectionLabel}>TÉCNICA</Text>

                  <Pressable
                    style={({ pressed }) => [styles.menuOption, pressed && { opacity: 0.72 }]}
                    onPress={handleToggleParciales}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.menuOptionText}>
                        {serieSeleccionada?.repsParciales
                          ? `Repeticiones parciales · +${serieSeleccionada.repsParciales}p`
                          : 'Repeticiones parciales'}
                      </Text>
                      <Text style={styles.menuOptionSub}>
                        {serieSeleccionada?.repsParciales
                          ? 'Toca para quitarlas'
                          : 'Repeticiones extra después del fallo muscular'}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.menuOption,
                      !puedeAnadirDrop && styles.menuOptionDisabled,
                      pressed && puedeAnadirDrop && { opacity: 0.72 },
                    ]}
                    onPress={handleAnadirDrop}
                    disabled={!puedeAnadirDrop}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.menuOptionText}>
                        {puedeAnadirDrop
                          ? dropsActuales.length > 0
                            ? `Drop Set · añadir otro (${dropsActuales.length}/${DROPSET_MAX_DROPS})`
                            : 'Drop Set'
                          : 'Drop Set · límite alcanzado'}
                      </Text>
                      <Text style={styles.menuOptionSub}>
                        Menos peso y más repeticiones, sin descanso
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [styles.menuOption, pressed && { opacity: 0.72 }]}
                    onPress={handleToggleRestPause}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.menuOptionText}>
                        {serieSeleccionada?.esRestPause ? 'Quitar Rest-Pause' : 'Rest-Pause'}
                      </Text>
                      <Text style={styles.menuOptionSub}>
                        {serieSeleccionada?.esRestPause
                          ? 'Vuelve a una serie convencional'
                          : 'Mismo peso con un breve descanso'}
                      </Text>
                    </View>
                  </Pressable>
                </>
              )}

              <Pressable
                style={({ pressed }) => [styles.menuOption, pressed && { opacity: 0.72 }]}
                onPress={handleToggleCalentamiento}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuOptionText}>
                    {serieSeleccionada?.tipo === 'calentamiento'
                      ? esCardio
                        ? 'Quitar split de calentamiento (W)'
                        : 'Quitar serie de calentamiento (W)'
                      : esCardio
                      ? 'Split de calentamiento (W)'
                      : 'Serie de calentamiento (W)'}
                  </Text>
                  <Text style={styles.menuOptionSub}>
                    {serieSeleccionada?.tipo === 'calentamiento'
                      ? 'Vuelve a contar como bloque principal'
                      : 'Marca la fila como calentamiento previo'}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.menuOption,
                  styles.menuOptionDelete,
                  pressed && { opacity: 0.72 },
                ]}
                onPress={handleEliminar}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.menuOptionText, { color: '#F08A9B' }]}>
                    {esCardio ? 'Eliminar split' : 'Eliminar serie'}
                  </Text>
                  <Text style={styles.menuOptionSub}>Se puede deshacer</Text>
                </View>
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
});

export default TablaSeriesFocus;

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  tableCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    backgroundColor: 'rgba(10, 12, 17, 0.78)',
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  headerCol: {
    color: 'rgba(255, 255, 255, 0.56)',
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    letterSpacing: 0.45,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  headerColTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  headerColSub: {
    color: 'rgba(255, 255, 255, 0.32)',
    fontFamily: fuentes.medium,
    fontSize: 7.5,
    letterSpacing: 0.1,
    textAlign: 'center',
    marginTop: 1,
  },
  headerColBtnStack: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRadius: 6,
  },
  colSet: {
    width: 32,
    textAlign: 'center',
  },
  colPrevia: {
    width: 60,
    textAlign: 'center',
  },
  colPreviaUni: {
    width: 50,
    textAlign: 'center',
  },
  colInput: {
    flex: 1,
    textAlign: 'center',
  },
  colRirHeader: {
    width: 60,
    textAlign: 'center',
  },
  colEstadoHeader: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colEstadoUni: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colMenuHeader: {
    width: 18,
  },
  seriesList: {
    gap: 6,
  },
  serieBlock: {
    gap: 4,
  },
  serieRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: 5,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
  },
  serieRowCompletada: {
    borderColor: 'rgba(23, 201, 100, 0.38)',
    backgroundColor: 'rgba(23, 201, 100, 0.08)',
  },
  serieRowNoHecha: {
    borderColor: 'rgba(239, 83, 80, 0.38)',
    backgroundColor: 'rgba(239, 83, 80, 0.08)',
  },
  serieStrike: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: '50%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.52)',
  },
  serieMetaRow: {
    minHeight: 16,
    marginLeft: 46,
    marginTop: -1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  serieEstadoBadge: {
    minHeight: 15,
    paddingHorizontal: 5,
    borderRadius: 5,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  serieFalloBadge: {
    borderColor: 'rgba(255,209,102,0.24)',
    backgroundColor: 'rgba(255,209,102,0.07)',
  },
  serieNoHechaBadge: {
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.035)',
  },
  serieRestPauseBadge: {
    borderColor: 'rgba(92,200,255,0.24)',
    backgroundColor: 'rgba(92,200,255,0.07)',
  },
  serieEstadoText: {
    fontFamily: fuentes.bold,
    fontSize: 7,
    letterSpacing: 0.35,
  },
  rangoFeedback: {
    color: noir.muted,
    fontFamily: fuentes.semiBold,
    fontSize: 8,
  },
  repsEnRango: {
    color: noir.mint,
  },
  repsBajoRango: {
    color: noir.champagne,
  },
  repsSobreRango: {
    color: '#F08A9B',
  },
  setNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  setNumBadgeDone: {
    backgroundColor: '#14B8A6',
    borderColor: '#2DD4BF',
  },
  setNumBadgeNoHecha: {
    borderColor: 'rgba(255,255,255,0.12)',
  },
  setNumWarmup: {
    backgroundColor: 'rgba(255, 209, 102, 0.12)',
    borderColor: 'rgba(255, 209, 102, 0.36)',
  },
  setNumIntervalo: {
    backgroundColor: 'rgba(92, 200, 255, 0.14)',
    borderColor: 'rgba(92, 200, 255, 0.42)',
  },
  setNumText: {
    color: noir.platinum,
    fontFamily: fuentes.black,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  setNumTextDone: {
    color: '#FFFFFF',
  },
  setNumTextWarmup: {
    color: noir.champagne,
  },
  setNumTextIntervalo: {
    color: '#8AD9FF',
    fontSize: 9,
  },
  colPreviaBox: {
    width: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  colPreviaUniBox: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 1,
  },
  colPreviaText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: fuentes.bold,
    fontSize: 9.5,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  colPreviaEmpty: {
    color: 'rgba(255, 255, 255, 0.32)',
    fontFamily: fuentes.medium,
    fontSize: 10,
    textAlign: 'center',
  },
  repsColWrap: {
    flex: 1,
    alignItems: 'center',
  },
  repsObjetivoSub: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontFamily: fuentes.medium,
    fontSize: 8,
    marginTop: 2,
    textAlign: 'center',
  },
  inputBox: {
    flex: 1,
    width: '100%',
    height: 32,
    marginHorizontal: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(5, 7, 11, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputBoxDrop: {
    backgroundColor: 'rgba(92, 200, 255, 0.035)',
    borderColor: 'rgba(92, 200, 255, 0.14)',
  },
  inputBoxUnilateralI: {
    backgroundColor: 'rgba(179, 148, 255, 0.06)',
    borderColor: 'rgba(179, 148, 255, 0.18)',
  },
  inputBoxActivo: {
    borderColor: 'rgba(92, 200, 255, 0.7)',
    backgroundColor: 'rgba(92, 200, 255, 0.1)',
  },
  inputText: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
  },
  inputTextActivo: {
    color: '#C9F1FF',
  },
  inputPlaceholder: {
    color: 'rgba(255, 255, 255, 0.22)',
  },
  inputBoxRepsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  inputBoxParcialesActivo: {
    borderColor: 'rgba(255, 209, 102, 0.65)',
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
  },
  repsTouchArea: {
    paddingHorizontal: 2,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  parcialesBadgeTouch: {
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.3)',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 5,
    marginLeft: 2,
  },
  parcialesBadgeTouchActivo: {
    backgroundColor: 'rgba(255, 209, 102, 0.24)',
    borderColor: 'rgba(255, 209, 102, 0.7)',
  },
  parcialesTag: {
    color: noir.champagne,
    fontSize: 8.5,
    fontFamily: fuentes.black,
  },
  parcialesTagActivo: {
    color: '#FFE6A8',
    fontFamily: fuentes.black,
  },
  rirBox: {
    width: 36,
    height: 32,
    marginHorizontal: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rirPillBtn: {
    width: 58,
    height: 32,
    marginHorizontal: 2,
    paddingHorizontal: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  rirPillBtnFallo: {
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    borderColor: 'rgba(255, 209, 102, 0.32)',
  },
  rirPillText: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  rirPillTextFallo: {
    color: '#FFE6A8',
  },
  rirPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginLeft: 32,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(13, 16, 24, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  rirChipOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  rirChipOptionActivo: {
    backgroundColor: 'rgba(63, 242, 176, 0.15)',
    borderColor: 'rgba(63, 242, 176, 0.45)',
  },
  rirChipOptionFalloActivo: {
    backgroundColor: noir.champagne,
    borderColor: noir.champagne,
  },
  rirChipOptionText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 10,
  },
  rirChipOptionTextActivo: {
    color: noir.mint,
  },
  serieRirUniBadge: {
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
  },
  rirBoxActivo: {
    borderColor: 'rgba(92, 200, 255, 0.65)',
    backgroundColor: 'rgba(92, 200, 255, 0.1)',
  },
  rirText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  rirTextActivo: {
    color: '#C9F1FF',
  },
  rirPlaceholder: {
    color: 'rgba(255, 255, 255, 0.28)',
  },
  estadoActions: {
    width: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginLeft: 2,
  },
  estadoActionsUni: {
    width: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginLeft: 2,
  },
  estadoBtn: {
    width: 23,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  estadoBtnDoneActive: {
    backgroundColor: '#17C964',
    borderColor: '#22C55E',
  },
  estadoBtnDoneIdle: {
    backgroundColor: 'rgba(23, 201, 100, 0.14)',
    borderColor: 'rgba(23, 201, 100, 0.28)',
  },
  estadoBtnPendActive: {
    backgroundColor: '#EF5350',
    borderColor: '#F87171',
  },
  estadoBtnPendIdle: {
    backgroundColor: 'rgba(239, 83, 80, 0.14)',
    borderColor: 'rgba(239, 83, 80, 0.26)',
  },
  checkButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    marginLeft: 2,
  },
  checkButtonActive: {
    backgroundColor: noir.mint,
    borderColor: noir.mint,
  },
  checkButtonDrop: {
    width: 26,
    height: 26,
  },
  menuButton: {
    width: 18,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 1,
  },
  dropDeleteButton: {
    width: 24,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 1,
  },
  dropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    paddingLeft: 18,
    marginLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(92, 200, 255, 0.18)',
  },
  dropBadge: {
    width: 23,
    height: 23,
    borderRadius: 6,
    backgroundColor: 'rgba(92, 200, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  dropBadgeText: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 8.5,
  },
  addSerieButton: {
    marginTop: 12,
    marginHorizontal: 6,
    minHeight: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.13)',
    backgroundColor: 'rgba(255, 255, 255, 0.018)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addSerieButtonPressed: {
    backgroundColor: 'rgba(92, 200, 255, 0.06)',
    borderColor: 'rgba(92, 200, 255, 0.3)',
  },
  addSerieText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 10,
    letterSpacing: 0.15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.76)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    maxHeight: '90%',
    backgroundColor: noir.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  menuHandle: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignSelf: 'center',
    marginTop: 9,
    marginBottom: 2,
  },
  menuScrollContent: {
    padding: 18,
    paddingBottom: 34,
    gap: 9,
  },
  menuHeader: {
    marginBottom: 2,
  },
  menuKicker: {
    color: noir.info,
    fontFamily: fuentes.bold,
    fontSize: 8,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  menuTitle: {
    color: noir.text,
    fontFamily: fuentes.black,
    fontSize: 18,
    letterSpacing: -0.3,
    marginTop: 1,
  },
  menuSubtitle: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 10,
    marginTop: 1,
  },
  menuSectionLabel: {
    color: noir.muted2,
    fontFamily: fuentes.bold,
    fontSize: 7.4,
    letterSpacing: 0.85,
    textTransform: 'uppercase',
    marginTop: 4,
    marginLeft: 3,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  menuOptionDisabled: {
    opacity: 0.45,
  },
  menuOptionSwap: {
    borderColor: 'rgba(92, 200, 255, 0.12)',
    backgroundColor: 'rgba(92, 200, 255, 0.035)',
  },
  menuOptionRoutine: {
    borderColor: 'rgba(179, 148, 255, 0.12)',
    backgroundColor: 'rgba(179, 148, 255, 0.035)',
  },
  menuIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  menuIconInfo: {
    backgroundColor: 'rgba(92, 200, 255, 0.075)',
    borderColor: 'rgba(92, 200, 255, 0.18)',
  },
  menuIconChamp: {
    backgroundColor: 'rgba(255, 209, 102, 0.075)',
    borderColor: 'rgba(255, 209, 102, 0.18)',
  },
  menuIconLav: {
    backgroundColor: 'rgba(179, 148, 255, 0.075)',
    borderColor: 'rgba(179, 148, 255, 0.18)',
  },
  menuIconDanger: {
    backgroundColor: 'rgba(240, 138, 155, 0.075)',
    borderColor: 'rgba(240, 138, 155, 0.18)',
  },
  menuOptionText: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 13,
  },
  menuOptionSub: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9.5,
    lineHeight: 12,
    marginTop: 1,
  },
  menuOptionDelete: {
    marginTop: 5,
    borderColor: 'rgba(240, 138, 155, 0.13)',
    backgroundColor: 'rgba(240, 138, 155, 0.035)',
  },
  menuConfigBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    gap: 9,
  },
  rangeLabel: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 11,
  },
  rangeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rangeInput: {
    minWidth: 104,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.2)',
    backgroundColor: 'rgba(0,0,0,0.2)',
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 14,
    textAlign: 'center',
  },
  menuConfigHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  switchBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  switchBadgeActivo: {
    backgroundColor: 'rgba(255, 209, 102, 0.14)',
    borderColor: 'rgba(255, 209, 102, 0.45)',
  },
  switchBadgeInactivo: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  switchBadgeText: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontFamily: fuentes.bold,
    fontSize: 7.4,
    letterSpacing: 0.35,
  },
  switchBadgeTextActivo: {
    color: noir.champagne,
  },
  parcialesConfigRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  parcialesStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.22)',
    paddingHorizontal: 3,
    paddingVertical: 2,
    gap: 5,
  },
  stepperBtn: {
    width: 25,
    height: 25,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    color: noir.champagne,
    fontFamily: fuentes.black,
    fontSize: 13,
    minWidth: 32,
    textAlign: 'center',
  },
  parcialesChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    justifyContent: 'flex-end',
  },
  chipParcial: {
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  chipParcialActivo: {
    backgroundColor: 'rgba(255, 209, 102, 0.17)',
    borderColor: 'rgba(255, 209, 102, 0.55)',
  },
  chipParcialText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: fuentes.bold,
    fontSize: 10,
  },
  chipParcialTextActivo: {
    color: noir.champagne,
  },
  // ── Column header dropdown styles ───────────────────────────────────────────────────
  headerColBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 3,
    borderRadius: 5,
  },
  headerColBtnActivo: {
    backgroundColor: 'rgba(63, 242, 176, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(63, 242, 176, 0.25)',
  },
  headerColTextActivo: {
    color: noir.mint,
  },
  cargaDetalle: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9,
    marginLeft: 50,
    marginTop: 3,
  },
  colDropdown: {
    marginHorizontal: 6,
    marginBottom: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(10, 12, 17, 0.9)',
    overflow: 'hidden',
  },
  estadoDropdownHead: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  estadoDropdownTitle: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  estadoDropdownSub: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9,
    marginTop: 2,
  },
  colDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    gap: 8,
  },
  colDropdownItemActivo: {
    backgroundColor: 'rgba(63, 242, 176, 0.07)',
  },
  colDropdownItemActivoNoHecha: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  colDropdownItemActivoFallo: {
    backgroundColor: 'rgba(255, 209, 102, 0.07)',
  },
  colDropdownItemText: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 12,
  },
  colDropdownItemTextActivo: {
    color: noir.mint,
  },
  colDropdownItemSub: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9,
    marginTop: 1,
  },
  colDropdownDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginVertical: 2,
  },
  skeletonPrevia: {
    width: 44,
    height: 11,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  insigniaPR: {
    borderColor: 'rgba(255, 209, 102, 0.48)',
    backgroundColor: 'rgba(255, 209, 102, 0.14)',
  },
  insigniaSobrecarga: {
    borderColor: 'rgba(63, 242, 176, 0.42)',
    backgroundColor: 'rgba(63, 242, 176, 0.12)',
  },
});
