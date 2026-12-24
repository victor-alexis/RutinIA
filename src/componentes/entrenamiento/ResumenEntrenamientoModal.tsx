import { styles } from './ResumenEntrenamientoModal.estilos';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { fuentes, noir } from '../../constantes/colores';
import FondoPantalla from '../comunes/FondoPantalla';
import TextoBrillante from '../efectos/TextoBrillante';
import { BotonMetalLiquido } from '../efectos/BotonMetalLiquido';
import EjercicioGif from './EjercicioGif';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { formatearTiempoTexto } from '../../utilidades/temporizador';
import { useLayout } from '../../hooks/useLayout';
import type { CargaSerie, TipoSerieRegistro } from '../../tipos';
import { formatearDetalleCarga } from '../../utilidades/cargasEjercicio';
import { calcular1RMEstimado } from '../../utilidades/calculadoraFuerza';
import {
  formatearTiempoCardioCompacto,
  parsearNumeroCardio,
  parsearTiempoAMinutos,
} from '../../utilidades/cardio';
import {
  DatosSerieVisual,
  ResumenTecnicasSesion,
  TarjetaSerieDetalle,
} from './TarjetaSerieDetalle';

export type SerieResumen = {
  peso: string;
  reps: string;
  pesoI: string;
  repsI: string;
  carga?: CargaSerie;
  cargaI?: CargaSerie;
  completado?: boolean;
  estado?: 'normal' | 'fallo' | 'no_hecha';
  tipo?: TipoSerieRegistro;
  repsMin?: number;
  repsMax?: number;
  rir: string;
  nota: string;
  repsParciales?: number;
  esDropset?: boolean;
  esRestPause?: boolean;
  drops?: { orden: number; kg: string; reps: string; rir?: string }[];
  esCardio?: boolean;
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
};

export type EjercicioResumen = {
  id: string;
  nombre: string;
  esUnilateral: boolean;
  esCardio?: boolean;
  seriesTotal: number;
  seriesCompletadas: number;
  seriesNoHechas: number;
  pesoMaximo: number;
  repsMaximas: number;
  tiempoTotalMin?: number;
  velocidadMedia?: number;
  intensidadResumen?: string;
  tieneSobrecarga: boolean;
  notaEjercicio: string;
  origenSesion?: 'rutina' | 'solo_hoy';
  ordenSesion?: number;
  series: SerieResumen[];
};

export type EjercicioEdicionResumen = {
  id: string;
  notaEjercicio: string;
  series: SerieResumen[];
};

export type EdicionResumen = {
  notasSesion: string;
  ejercicios: EjercicioEdicionResumen[];
};

type Props = {
  visible: boolean;
  nombreRutina: string;
  fechaTexto: string;
  segundosTranscurridos: number;
  totalSeriesEnSesion: number;
  totalSeriesCompletadas: number;
  totalSeriesNoHechas: number;
  volumenTotalKg?: number;
  ejerciciosResumen: EjercicioResumen[];
  notasSesion: string;
  onChangeNotasSesion?: (text: string) => void;
  guardando: boolean;
  onClose: () => void; // Volver a editar o cerrar
  onConfirmarGuardar: () => void;
  onDescartarSesion: () => void;
  esSoloLectura?: boolean;
  onGuardarEdiciones?: (edicion: EdicionResumen) => Promise<void> | void;
};

function parsearNumeroSimple(valor?: string | number | null): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  const raw = (valor || '').trim().replace(',', '.');
  if (!raw) return 0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function serieResumenTieneContenido(serie: SerieResumen, esCardio = false): boolean {
  if (serie.estado === 'no_hecha' || serie.completado || Boolean(serie.nota?.trim())) {
    return true;
  }
  if (esCardio || serie.esCardio) {
    return Boolean(
      serie.tiempoCardio ||
        serie.velocidad ||
        serie.distancia ||
        serie.ritmo ||
        serie.nivelCardio ||
        serie.intensidad
    );
  }
  return Boolean(
    serie.peso ||
      serie.reps ||
      serie.pesoI ||
      serie.repsI ||
      serie.carga ||
      serie.cargaI ||
      (serie.drops && serie.drops.length > 0)
  );
}

function mapearSerieResumenAVisual(
  serie: SerieResumen,
  index: number,
  esUnilateral: boolean,
  esCardio: boolean
): DatosSerieVisual {
  const esCardioSet = Boolean(esCardio || serie.esCardio);
  const tiempoMin = esCardioSet ? parsearTiempoAMinutos(serie.tiempoCardio) : 0;
  return {
    setNum: index + 1,
    esUnilateral,
    esCardio: esCardioSet,
    tipo: serie.tipo,
    estado: serie.estado,
    completado: serie.completado,
    pesoD: parsearNumeroSimple(serie.peso),
    placasD:
      serie.carga?.tipo === 'placas'
        ? Math.max(0, Math.floor(serie.carga.placas || 0))
        : 0,
    repsD: Math.floor(parsearNumeroSimple(serie.reps)),
    pesoI: parsearNumeroSimple(serie.pesoI || serie.peso),
    placasI:
      serie.cargaI?.tipo === 'placas'
        ? Math.max(0, Math.floor(serie.cargaI.placas || 0))
        : serie.carga?.tipo === 'placas'
        ? Math.max(0, Math.floor(serie.carga.placas || 0))
        : 0,
    repsI: Math.floor(parsearNumeroSimple(serie.repsI || serie.reps)),
    rirTexto: serie.rir || '',
    repsMin: serie.repsMin,
    repsMax: serie.repsMax,
    repsParciales: serie.repsParciales || 0,
    esDropset: Boolean(serie.esDropset || (serie.drops && serie.drops.length > 0)),
    esRestPause: Boolean(serie.esRestPause),
    drops: (serie.drops || []).map((d, dIdx) => {
      const rirDrop = (d.rir || '').trim();
      const rirNum = rirDrop ? Number(rirDrop.replace(',', '.')) : NaN;
      return {
        orden: d.orden || dIdx + 1,
        kg: parsearNumeroSimple(d.kg),
        reps: Math.floor(parsearNumeroSimple(d.reps)),
        rir: Number.isFinite(rirNum) ? rirNum : null,
      };
    }),
    carga: serie.carga,
    cargaI: serie.cargaI,
    nota: serie.nota || '',
    tiempoCardio: serie.tiempoCardio,
    tiempoMin,
    velocidad: esCardioSet ? parsearNumeroCardio(serie.velocidad) : 0,
    distancia: esCardioSet ? parsearNumeroCardio(serie.distancia) : 0,
    ritmo: serie.ritmo,
    nivelCardio: esCardioSet ? parsearNumeroCardio(serie.nivelCardio) : 0,
    intensidad: serie.intensidad,
  };
}

export default function ResumenEntrenamientoModal({
  visible,
  nombreRutina,
  fechaTexto,
  segundosTranscurridos,
  totalSeriesEnSesion,
  totalSeriesCompletadas,
  totalSeriesNoHechas,
  ejerciciosResumen,
  notasSesion,
  guardando,
  onClose,
  onConfirmarGuardar,
  onDescartarSesion,
  esSoloLectura = false,
  onGuardarEdiciones,
}: Props) {
  const {
    isCompact,
    topInset,
    barBottomPadding,
    leftInset,
    rightInset,
    gutter,
    contentMaxWidth,
  } = useLayout();
  const [modoEdicion, setModoEdicion] = useState(false);
  const [ejercicioEditando, setEjercicioEditando] = useState<string | null>(null);
  const [ejerciciosDraft, setEjerciciosDraft] = useState<EjercicioEdicionResumen[]>([]);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState<string | null>(null);
  const [confirmarTerminarVisible, setConfirmarTerminarVisible] = useState(false);

  const porcentajeProgreso =
    totalSeriesEnSesion > 0
      ? Math.min(100, Math.round((totalSeriesCompletadas / totalSeriesEnSesion) * 100))
      : 0;
  const totalSobrecargas = ejerciciosResumen.filter((e) => e.tieneSobrecarga).length;
  const totalEjerciciosCompletados = ejerciciosResumen.filter(
    (e) => e.seriesTotal > 0 && e.seriesCompletadas >= e.seriesTotal
  ).length;
  const tiempoTexto =
    segundosTranscurridos > 0 ? formatearTiempoTexto(segundosTranscurridos) : '—';

  const iniciarEdicion = () => {
    setErrorEdicion(null);
    setEjerciciosDraft(
      ejerciciosResumen.map((ej) => ({
        id: ej.id,
        notaEjercicio: ej.notaEjercicio || '',
        series: ej.series.map((serie) => ({ ...serie })),
      }))
    );
    setEjercicioEditando(ejerciciosResumen[0]?.id || null);
    setModoEdicion(true);
  };

  const cancelarEdicion = () => {
    setErrorEdicion(null);
    setModoEdicion(false);
    setEjercicioEditando(null);
    setEjerciciosDraft([]);
  };

  const handleEditar = () => {
    if (!esSoloLectura) {
      onClose();
      return;
    }
    if (modoEdicion) {
      cancelarEdicion();
    } else {
      iniciarEdicion();
    }
  };

  const actualizarSerieDraft = (
    ejercicioId: string,
    serieIdx: number,
    campo: keyof SerieResumen,
    valor: string
  ) => {
    setEjerciciosDraft((prev) =>
      prev.map((ej) =>
        ej.id !== ejercicioId
          ? ej
          : {
              ...ej,
              series: ej.series.map((serie, idx) =>
                idx === serieIdx ? { ...serie, [campo]: valor } : serie
              ),
            }
      )
    );
  };

  const actualizarNotaEjercicioDraft = (ejercicioId: string, valor: string) => {
    setEjerciciosDraft((prev) =>
      prev.map((ej) => (ej.id === ejercicioId ? { ...ej, notaEjercicio: valor } : ej))
    );
  };

  const handleGuardarEdicion = async () => {
    if (!onGuardarEdiciones || guardandoEdicion) return;
    try {
      setErrorEdicion(null);
      setGuardandoEdicion(true);
      await onGuardarEdiciones({
        notasSesion,
        ejercicios: ejerciciosDraft,
      });
      setModoEdicion(false);
      setEjercicioEditando(null);
    } catch (error: any) {
      setErrorEdicion(
        error?.message || 'No se pudieron guardar los cambios. Revisa tu conexión.'
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const ejerciciosVista = useMemo(() => {
    if (!modoEdicion) return ejerciciosResumen;
    return ejerciciosResumen.map((ej) => {
      const draft = ejerciciosDraft.find((item) => item.id === ej.id);
      return draft
        ? { ...ej, notaEjercicio: draft.notaEjercicio, series: draft.series }
        : ej;
    });
  }, [ejerciciosResumen, ejerciciosDraft, modoEdicion]);

  if (!visible) return null;

  const dockPaddingBottom = Math.max(barBottomPadding, 12);

  return (
    <KeyboardAvoidingView
      style={styles.overlayContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
    >
      <FondoPantalla>
        <View style={styles.outer}>
          <View
            style={[
              styles.container,
              {
                width: '100%',
                maxWidth: contentMaxWidth,
                alignSelf: 'center',
                paddingTop: Math.max(12, topInset),
                paddingLeft: Math.max(gutter, leftInset),
                paddingRight: Math.max(gutter, rightInset),
              },
            ]}
          >
            {/* Barra superior */}
            <View style={styles.topBar}>
              <Pressable
                onPress={onClose}
                style={styles.closeIconButton}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Cerrar resumen"
              >
                <Ionicons name="chevron-down" size={18} color={noir.platinum} />
              </Pressable>

              <View style={styles.topCenter}>
                <Text style={styles.topKicker}>RESUMEN</Text>
                <Text style={styles.topSubtext} numberOfLines={1}>
                  {fechaTexto}
                </Text>
              </View>

              {esSoloLectura ? (
                <Pressable
                  onPress={handleEditar}
                  disabled={guardando || guardandoEdicion}
                  style={({ pressed }) => [
                    styles.editPill,
                    modoEdicion && styles.editPillActive,
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={modoEdicion ? 'Cancelar edición' : 'Editar resumen'}
                >
                  <Ionicons
                    name={modoEdicion ? 'close' : 'create-outline'}
                    size={11}
                    color={modoEdicion ? noir.champagne : noir.info}
                  />
                  <Text style={[styles.editPillText, modoEdicion && styles.editPillTextActive]}>
                    {modoEdicion ? 'Cancelar' : 'Editar'}
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.topSpacer} />
              )}
            </View>

            <ScrollView
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: dockPaddingBottom + (esSoloLectura ? 92 : 128) },
                modoEdicion && styles.scrollContentEditing,
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Primera card concentrada: 1. Trofeo · 2. Tiempo · 3. Series */}
              <LinearGradient
                colors={['rgba(24, 27, 35, 0.96)', 'rgba(9, 11, 16, 0.98)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroCard}
              >
                <View style={styles.heroGlow} />

                <View style={styles.heroHeaderRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.heroKicker}>
                      {esSoloLectura ? 'SESIÓN REGISTRADA' : 'ENTRENAMIENTO COMPLETADO'}
                    </Text>
                    <View style={styles.heroTitleWrap}>
                      <TextoBrillante
                        text={nombreRutina}
                        color={noir.platinum}
                        shineColor="#FFFFFF"
                        speed={2.4}
                        fontSize={isCompact ? 20 : 22}
                        fontFamily={fuentes.black}
                        align="left"
                        width="100%"
                        height={30}
                      />
                    </View>
                    <Text style={styles.heroSub} numberOfLines={1}>
                      {totalEjerciciosCompletados}/{ejerciciosResumen.length} ejercicios completados
                      {totalSeriesNoHechas > 0 ? ` · ${totalSeriesNoHechas} no hechas` : ''}
                    </Text>
                  </View>

                  <View style={styles.heroRightBadges}>
                    <View style={styles.doneBadge}>
                      <Ionicons name="checkmark-circle" size={10} color={noir.mint} />
                      <Text style={styles.doneBadgeText}>
                        {esSoloLectura ? 'Guardado' : 'Registro listo'}
                      </Text>
                    </View>
                    {totalSobrecargas > 0 && (
                      <View style={styles.heroPrPill}>
                        <Ionicons name="trending-up" size={10} color={noir.champagne} />
                        <Text style={styles.heroPrPillText}>
                          {totalSobrecargas} {totalSobrecargas === 1 ? 'PR' : 'PRs'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.heroStatsStrip}>
                  {/* 1. Trofeo */}
                  <View style={styles.heroStatCol}>
                    <View style={styles.heroStatOrbTrophy}>
                      <Ionicons name="trophy" size={17} color={noir.champagne} />
                    </View>
                    <Text
                      style={styles.heroStatValue}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                    >
                      {porcentajeProgreso}%
                    </Text>
                    <Text style={styles.heroStatLabel}>PROGRESO</Text>
                  </View>

                  <View style={styles.heroStatDivider} />

                  {/* 2. Tiempo */}
                  <View style={styles.heroStatCol}>
                    <View style={styles.heroStatIconTime}>
                      <Ionicons name="time-outline" size={17} color={noir.champagne} />
                    </View>
                    <Text
                      style={styles.heroStatValue}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                    >
                      {tiempoTexto}
                    </Text>
                    <Text style={styles.heroStatLabel}>TIEMPO</Text>
                  </View>

                  <View style={styles.heroStatDivider} />

                  {/* 3. Series */}
                  <View style={styles.heroStatCol}>
                    <View style={styles.heroStatIconSeries}>
                      <Ionicons name="checkmark-done" size={17} color={noir.mint} />
                    </View>
                    <Text
                      style={styles.heroStatValue}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                    >
                      {totalSeriesCompletadas}/{totalSeriesEnSesion}
                    </Text>
                    <Text style={styles.heroStatLabel}>SERIES</Text>
                  </View>
                </View>

                <View style={styles.heroProgressTrack}>
                  <LinearGradient
                    colors={[noir.mint, noir.info, noir.pearl]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.heroProgressFill, { width: `${porcentajeProgreso}%` }]}
                  />
                </View>
              </LinearGradient>

              {errorEdicion && (
                <View style={styles.editErrorBanner}>
                  <Ionicons name="alert-circle-outline" size={15} color="#F7B6C1" />
                  <Text style={styles.editErrorText}>{errorEdicion}</Text>
                </View>
              )}

              {/* Desglose visual de ejercicios */}
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionKicker}>DESGLOSE</Text>
                    <Text style={styles.sectionTitle}>Ejercicios de la sesión</Text>
                  </View>
                  <View style={styles.sectionCountPill}>
                    <Text style={styles.sectionCountText}>
                      {totalEjerciciosCompletados}/{ejerciciosResumen.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.exerciseList}>
                  {ejerciciosVista.map((ej, idx) => {
                    const completo = ej.seriesTotal > 0 && ej.seriesCompletadas >= ej.seriesTotal;
                    const parcial = !completo && ej.seriesCompletadas > 0;
                    const ejProgreso =
                      ej.seriesTotal > 0
                        ? Math.min(100, Math.round((ej.seriesCompletadas / ej.seriesTotal) * 100))
                        : 0;
                    const nombreVisible =
                      parsearEjercicioInfo({ nombre: ej.nombre }).nombreLimpio || ej.nombre;
                    const gifInfo = obtenerGifEjercicio(nombreVisible);
                    const draft = ejerciciosDraft.find((item) => item.id === ej.id);
                    const abierto = modoEdicion && ejercicioEditando === ej.id;
                    const seriesVisuales = ej.series.map((serie, sIdx) =>
                      mapearSerieResumenAVisual(
                        serie,
                        sIdx,
                        ej.esUnilateral,
                        Boolean(ej.esCardio)
                      )
                    );
                    const mostrarSeries = ej.series.some((serie) =>
                      serieResumenTieneContenido(serie, Boolean(ej.esCardio))
                    );
                    let maxCargaEj = 0;
                    let mejorScoreEj = 0;
                    let mejorSetEj: number | null = null;
                    let efectivasEj = 0;
                    for (const sv of seriesVisuales) {
                      if (sv.estado === 'no_hecha') continue;
                      if (sv.esCardio) {
                        maxCargaEj = Math.max(maxCargaEj, sv.tiempoMin || 0);
                        continue;
                      }
                      const usarPl = sv.carga?.tipo === 'placas' || (sv.placasD || 0) > 0;
                      const cD = usarPl ? sv.placasD || 0 : sv.pesoD;
                      const cI = sv.esUnilateral
                        ? usarPl
                          ? sv.placasI || 0
                          : sv.pesoI || 0
                        : 0;
                      maxCargaEj = Math.max(maxCargaEj, cD, cI);
                      if (sv.tipo !== 'calentamiento') {
                        efectivasEj += 1;
                        const e1 = Math.max(
                          calcular1RMEstimado(cD, sv.repsD) || 0,
                          calcular1RMEstimado(cI, sv.repsI || 0) || 0
                        );
                        const score = e1 > 0 ? e1 : Math.max(sv.repsD, sv.repsI || 0);
                        if (score > mejorScoreEj) {
                          mejorScoreEj = score;
                          mejorSetEj = sv.setNum;
                        }
                      }
                    }
                    const mejorSerieSetNum = efectivasEj >= 2 ? mejorSetEj : null;

                    return (
                      <View key={ej.id} style={styles.exerciseCardWrap}>
                        <Pressable
                          onPress={() => {
                            if (!modoEdicion) return;
                            setEjercicioEditando(abierto ? null : ej.id);
                          }}
                          disabled={!modoEdicion}
                          style={({ pressed }) => [
                            styles.exerciseCard,
                            completo && styles.exerciseCardDone,
                            modoEdicion && styles.exerciseCardEditing,
                            pressed && modoEdicion && { opacity: 0.85 },
                          ]}
                        >
                          <View
                            style={[
                              styles.exerciseAccentBar,
                              parcial && styles.exerciseAccentBarPartial,
                              completo && styles.exerciseAccentBarDone,
                            ]}
                          />

                          <View style={styles.exerciseTopRow}>
                            <View
                              style={[
                                styles.exerciseThumbBox,
                                completo && styles.exerciseThumbBoxDone,
                              ]}
                            >
                              <EjercicioGif
                                uri={gifInfo.gifUrl}
                                style={styles.exerciseThumbImage}
                                contentFit="contain"
                                animated={false}
                                paused
                              />
                              <View
                                style={[
                                  styles.exerciseIndexCorner,
                                  completo && styles.exerciseIndexCornerDone,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.exerciseIndexText,
                                    completo && styles.exerciseIndexTextDone,
                                  ]}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.exerciseTitleBlock}>
                              <Text style={styles.exerciseNameText} numberOfLines={2}>
                                {nombreVisible}
                              </Text>

                              <View style={styles.exerciseBadgesRow}>
                                {ej.esCardio ? (
                                  Boolean(ej.tiempoTotalMin || ej.velocidadMedia || ej.intensidadResumen) && (
                                    <View style={styles.maxChip}>
                                      <Ionicons name="stopwatch-outline" size={9} color={noir.champagne} />
                                      <Text style={styles.maxChipText}>
                                        {[
                                          ej.tiempoTotalMin
                                            ? formatearTiempoCardioCompacto(ej.tiempoTotalMin)
                                            : '',
                                          ej.velocidadMedia ? `${ej.velocidadMedia} km/h` : '',
                                          ej.intensidadResumen || '',
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </Text>
                                    </View>
                                  )
                                ) : (
                                  <>
                                    {ej.pesoMaximo > 0 && (
                                      <View style={styles.maxChip}>
                                        <Ionicons name="barbell-outline" size={9} color={noir.champagne} />
                                        <Text style={styles.maxChipText}>
                                          Máx {ej.pesoMaximo} kg × {ej.repsMaximas}
                                        </Text>
                                      </View>
                                    )}
                                    {ej.esUnilateral && (
                                      <View style={styles.unilateralBadge}>
                                        <Text style={styles.unilateralBadgeText}>D/I</Text>
                                      </View>
                                    )}
                                  </>
                                )}
                                {ej.tieneSobrecarga && (
                                  <View style={styles.prBadge}>
                                    <Ionicons name="trending-up" size={8} color={noir.champagne} />
                                    <Text style={styles.prBadgeText}>PR</Text>
                                  </View>
                                )}
                                {ej.origenSesion === 'solo_hoy' && (
                                  <View style={styles.todayBadge}>
                                    <Text style={styles.todayBadgeText}>Hoy</Text>
                                  </View>
                                )}
                                {ej.seriesNoHechas > 0 && (
                                  <Text style={styles.exerciseMetaMuted}>
                                    {ej.seriesNoHechas} no hechas
                                  </Text>
                                )}
                              </View>
                            </View>

                            {modoEdicion ? (
                              <Ionicons
                                name={abierto ? 'chevron-up' : 'chevron-down'}
                                size={16}
                                color={noir.info}
                              />
                            ) : (
                              <View
                                style={[
                                  styles.exerciseStatusPill,
                                  parcial && styles.exerciseStatusPillPartial,
                                  completo && styles.exerciseStatusPillDone,
                                ]}
                              >
                                <Ionicons
                                  name={completo ? 'checkmark-circle' : 'ellipse-outline'}
                                  size={12}
                                  color={
                                    completo
                                      ? noir.mint
                                      : parcial
                                      ? noir.info
                                      : noir.muted2
                                  }
                                />
                                <Text
                                  style={[
                                    styles.exerciseStatusText,
                                    parcial && styles.exerciseStatusTextPartial,
                                    completo && styles.exerciseStatusTextDone,
                                  ]}
                                >
                                  {ej.seriesCompletadas}/{ej.seriesTotal}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.exerciseProgressTrack}>
                            <View
                              style={[
                                styles.exerciseProgressFill,
                                completo && styles.exerciseProgressFillDone,
                                { width: `${ejProgreso}%` },
                              ]}
                            />
                          </View>

                          {mostrarSeries ? (
                            <View style={{ gap: 6, marginTop: 2 }}>
                              <ResumenTecnicasSesion
                                series={seriesVisuales}
                                esCardio={Boolean(ej.esCardio)}
                              />
                              {seriesVisuales.map((sv, sIdx) => {
                                const usarPl = sv.carga?.tipo === 'placas' || (sv.placasD || 0) > 0;
                                const cargaSv = sv.esCardio
                                  ? sv.tiempoMin || 0
                                  : Math.max(
                                      usarPl ? sv.placasD || 0 : sv.pesoD,
                                      sv.esUnilateral
                                        ? usarPl
                                          ? sv.placasI || 0
                                          : sv.pesoI || 0
                                        : 0
                                    );
                                const ratioCarga =
                                  maxCargaEj > 0 && cargaSv > 0
                                    ? cargaSv / maxCargaEj
                                    : 0;
                                return (
                                  <TarjetaSerieDetalle
                                    key={`${ej.id}-serie-visual-${sIdx}`}
                                    serie={sv}
                                    variante="compacto"
                                    esMejorSerie={
                                      !ej.esCardio && mejorSerieSetNum === sv.setNum
                                    }
                                    ratioCarga={ratioCarga}
                                  />
                                );
                              })}
                            </View>
                          ) : (
                            <Text style={styles.exerciseEmptySetsText}>
                              Sin series registradas aún
                            </Text>
                          )}

                          {Boolean(ej.notaEjercicio?.trim()) && (
                            <View style={styles.exerciseInlineNote}>
                              <Ionicons
                                name="document-text-outline"
                                size={11}
                                color={noir.lavender}
                              />
                              <Text style={styles.exerciseInlineNoteText} numberOfLines={2}>
                                {ej.notaEjercicio.trim()}
                              </Text>
                            </View>
                          )}
                        </Pressable>

                        {abierto && draft && (
                          <View style={styles.editBox}>
                            <View style={styles.editBoxHeader}>
                              <Ionicons name="create-outline" size={11} color={noir.info} />
                              <Text style={styles.editBoxTitle}>EDITAR {nombreVisible.toUpperCase()}</Text>
                            </View>
                            <TextInput
                              placeholder="Nota de este ejercicio (máquina, altura, sensaciones...)"
                              placeholderTextColor="rgba(255, 255, 255, 0.26)"
                              multiline
                              value={draft.notaEjercicio}
                              onChangeText={(valor) => actualizarNotaEjercicioDraft(ej.id, valor)}
                              textAlignVertical="top"
                              style={styles.editExerciseNoteInput}
                            />
                            {draft.series.map((serie, sIdx) => (
                              <View key={`${ej.id}-serie-${sIdx}`} style={styles.editSerieBlock}>
                                {(serie.carga || serie.cargaI) && (
                                  <Text style={styles.editSerieHint}>
                                    {formatearDetalleCarga(serie.carga)}
                                    {serie.cargaI ? ` · I: ${formatearDetalleCarga(serie.cargaI)}` : ''}
                                  </Text>
                                )}
                                  <View style={styles.editSerieHeader}>
                                    <View style={styles.editSerieBadge}>
                                      <Text style={styles.editSerieBadgeText}>
                                        {ej.esCardio ? `Sp${sIdx + 1}` : `S${sIdx + 1}`}
                                      </Text>
                                    </View>
                                    <Text style={styles.editSerieHint}>
                                      {ej.esCardio
                                        ? 'Ajusta los datos de este split'
                                        : 'Ajusta solo los datos de esta serie'}
                                    </Text>
                                  </View>
                                  {ej.esCardio ? (
                                    <View style={styles.editFieldsGrid}>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>TIEMPO (M)</Text>
                                        <TextInput
                                          value={serie.tiempoCardio || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'tiempoCardio', valor)}
                                          placeholder="min o mm:ss"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          keyboardType="numbers-and-punctuation"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>VEL. (KM/H)</Text>
                                        <TextInput
                                          value={serie.velocidad || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'velocidad', valor)}
                                          placeholder="km/h"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          keyboardType="decimal-pad"
                                          inputMode="decimal"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>DIST. (KM)</Text>
                                        <TextInput
                                          value={serie.distancia || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'distancia', valor)}
                                          placeholder="km"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          keyboardType="decimal-pad"
                                          inputMode="decimal"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>RITMO (MIN/KM)</Text>
                                        <TextInput
                                          value={serie.ritmo || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'ritmo', valor)}
                                          placeholder="5:30"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          keyboardType="numbers-and-punctuation"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>NIVEL</Text>
                                        <TextInput
                                          value={serie.nivelCardio || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'nivelCardio', valor)}
                                          placeholder="Nivel"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          keyboardType="decimal-pad"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                      <View style={styles.editField}>
                                        <Text style={styles.editFieldLabel}>INTENS.</Text>
                                        <TextInput
                                          value={serie.intensidad || ''}
                                          onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'intensidad', valor)}
                                          placeholder="Z1-Z5"
                                          placeholderTextColor="rgba(255,255,255,0.25)"
                                          style={styles.editFieldInput}
                                        />
                                      </View>
                                    </View>
                                  ) : ej.esUnilateral ? (
                                  <View style={styles.editFieldsGrid}>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>D · KG</Text>
                                      <TextInput
                                        value={serie.peso}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'peso', valor)}
                                        placeholder="kg"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="decimal-pad"
                                        inputMode="decimal"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>D · REPS</Text>
                                      <TextInput
                                        value={serie.reps}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'reps', valor)}
                                        placeholder="reps"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="number-pad"
                                        inputMode="numeric"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>I · KG</Text>
                                      <TextInput
                                        value={serie.pesoI}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'pesoI', valor)}
                                        placeholder="kg"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="decimal-pad"
                                        inputMode="decimal"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>I · REPS</Text>
                                      <TextInput
                                        value={serie.repsI}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'repsI', valor)}
                                        placeholder="reps"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="number-pad"
                                        inputMode="numeric"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>RIR</Text>
                                      <TextInput
                                        value={serie.rir}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'rir', valor)}
                                        placeholder="—"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="number-pad"
                                        inputMode="numeric"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                  </View>
                                ) : (
                                  <View style={styles.editFieldsGrid}>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>KG</Text>
                                      <TextInput
                                        value={serie.peso}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'peso', valor)}
                                        placeholder="kg"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="decimal-pad"
                                        inputMode="decimal"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>REPS</Text>
                                      <TextInput
                                        value={serie.reps}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'reps', valor)}
                                        placeholder="reps"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="number-pad"
                                        inputMode="numeric"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                    <View style={styles.editField}>
                                      <Text style={styles.editFieldLabel}>RIR</Text>
                                      <TextInput
                                        value={serie.rir}
                                        onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'rir', valor)}
                                        placeholder="—"
                                        placeholderTextColor="rgba(255,255,255,0.25)"
                                        keyboardType="number-pad"
                                        inputMode="numeric"
                                        style={styles.editFieldInput}
                                      />
                                    </View>
                                  </View>
                                )}
                                <TextInput
                                  value={serie.nota}
                                  onChangeText={(valor) => actualizarSerieDraft(ej.id, sIdx, 'nota', valor)}
                                  placeholder="Observación de esta serie (opcional)"
                                  placeholderTextColor="rgba(255,255,255,0.25)"
                                  style={styles.editSerieNoteInput}
                                />
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          </View>

          {/* Dock inferior siempre visible */}
          <View
            style={[
              styles.dock,
              {
                paddingBottom: dockPaddingBottom,
              },
            ]}
          >
            <View
              style={[
                styles.dockInner,
                {
                  maxWidth: contentMaxWidth,
                  paddingLeft: Math.max(gutter, leftInset),
                  paddingRight: Math.max(gutter, rightInset),
                },
              ]}
            >
              <BotonMetalLiquido
                titulo={
                  esSoloLectura
                    ? modoEdicion
                      ? guardandoEdicion
                        ? 'Guardando cambios…'
                        : 'Guardar cambios'
                      : 'Cerrar resumen'
                    : guardando
                    ? 'Guardando entrenamiento…'
                    : 'Guardar entrenamiento'
                }
                icon={
                  <Ionicons
                    name={
                      esSoloLectura
                        ? modoEdicion
                          ? 'save-outline'
                          : 'checkmark-done'
                        : 'cloud-upload-outline'
                    }
                    size={16}
                    color={noir.mint}
                  />
                }
                onPress={
                  esSoloLectura
                    ? modoEdicion
                      ? handleGuardarEdicion
                      : onClose
                    : onConfirmarGuardar
                }
                disabled={guardando || guardandoEdicion}
                tamano="normal"
                height={48}
                activo={visible && !guardando && !guardandoEdicion}
                style={{ alignSelf: 'stretch' }}
              />

              {!esSoloLectura && (
                <View style={styles.dockSecondaryRow}>
                  <Pressable
                    onPress={onClose}
                    disabled={guardando}
                    style={({ pressed }) => [
                      styles.dockSecondaryButton,
                      pressed && !guardando && { opacity: 0.72 },
                      guardando && { opacity: 0.5 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Seguir editando"
                  >
                    <Ionicons name="create-outline" size={14} color={noir.platinum} />
                    <Text
                      style={styles.dockSecondaryButtonText}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      Seguir editando
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setConfirmarTerminarVisible(true)}
                    disabled={guardando}
                    style={({ pressed }) => [
                      styles.dockDangerButton,
                      pressed && !guardando && { opacity: 0.72 },
                      guardando && { opacity: 0.5 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Terminar entrenamiento"
                  >
                    <Ionicons name="exit-outline" size={14} color="#F5A3B1" />
                    <Text
                      style={styles.dockDangerButtonText}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      Terminar entrenamiento
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>

          {/* Confirmación interna compatible con Web y Móvil */}
          {confirmarTerminarVisible && (
            <Pressable
              style={styles.confirmBackdrop}
              onPress={() => setConfirmarTerminarVisible(false)}
            >
              <Pressable
                style={styles.confirmCard}
                onPress={(event) => event.stopPropagation()}
              >
                <View style={styles.confirmHeader}>
                  <View style={styles.confirmIconBox}>
                    <Ionicons name="alert-circle-outline" size={20} color="#F5A3B1" />
                  </View>
                  <Text style={styles.confirmTitle}>¿Terminar entrenamiento?</Text>
                </View>
                <Text style={styles.confirmMessage}>
                  Se saldrá de la sesión actual sin guardarla en tu historial.
                </Text>
                <View style={styles.confirmActions}>
                  <Pressable
                    onPress={() => setConfirmarTerminarVisible(false)}
                    style={({ pressed }) => [
                      styles.confirmCancelBtn,
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Cancelar"
                  >
                    <Text style={styles.confirmCancelText}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setConfirmarTerminarVisible(false);
                      onDescartarSesion();
                    }}
                    style={({ pressed }) => [
                      styles.confirmDangerBtn,
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Confirmar terminar entrenamiento"
                  >
                    <Text style={styles.confirmDangerText}>Sí, terminar</Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          )}
        </View>
      </FondoPantalla>
    </KeyboardAvoidingView>
  );
}
