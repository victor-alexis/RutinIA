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
import {
  formatearIntensidadCardio,
  formatearTiempoCardioCompacto,
} from '../../utilidades/cardio';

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

function formatearResumenSerie(
  serie: SerieResumen,
  esUnilateral: boolean,
  esCardio = false
): { texto: string; tieneContenido: boolean } {
  if (serie.estado === 'no_hecha') {
    return { texto: 'No hecha', tieneContenido: true };
  }

  if (esCardio || serie.esCardio) {
    const partes: string[] = [];
    if (serie.tipo === 'intervalo') partes.push('Intervalo');
    else if (serie.tipo === 'calentamiento') partes.push('Calent.');
    if (serie.tiempoCardio) {
      partes.push(
        serie.tiempoCardio.includes(':') ? serie.tiempoCardio : `${serie.tiempoCardio} min`
      );
    }
    if (serie.velocidad) partes.push(`${serie.velocidad} km/h`);
    if (serie.distancia) partes.push(`${serie.distancia} km`);
    if (serie.nivelCardio) partes.push(`Nv ${serie.nivelCardio}`);
    if (serie.ritmo) partes.push(`${serie.ritmo}/km`);
    if (serie.intensidad) partes.push(formatearIntensidadCardio(serie.intensidad, true));

    const texto = partes.join(' · ');
    const tieneContenido = Boolean(texto || serie.completado || serie.nota);
    return {
      texto: texto || (serie.completado ? 'Completado' : 'Pendiente'),
      tieneContenido,
    };
  }

  const carga = serie.carga;
  let base = '';

  if (esUnilateral) {
    const ladoD = [serie.peso ? `${serie.peso} kg` : '', serie.reps ? `×${serie.reps}` : '']
      .filter(Boolean)
      .join(' ');
    const pesoI = serie.pesoI || serie.peso;
    const repsI = serie.repsI || serie.reps;
    const ladoI = [pesoI ? `${pesoI} kg` : '', repsI ? `×${repsI}` : '']
      .filter(Boolean)
      .join(' ');
    if (ladoD || ladoI) {
      base = `D ${ladoD || '—'} · I ${ladoI || '—'}`;
    }
  } else if (carga?.tipo === 'placas') {
    const placas = `${carga.placas || 0} pl`;
    const kg = serie.peso ? ` (${serie.peso} kg)` : '';
    const reps = serie.reps ? ` × ${serie.reps}` : '';
    base = `${placas}${kg}${reps}`;
  } else if (serie.peso && serie.reps) {
    base = `${serie.peso} kg × ${serie.reps}`;
  } else if (serie.peso) {
    base = `${serie.peso} kg`;
  } else if (serie.reps) {
    base = `${serie.reps} reps`;
  } else if (carga) {
    base = formatearDetalleCarga(carga);
  }

  const extras: string[] = [];
  if (!serie.reps && serie.repsMin) {
    const rango =
      serie.repsMax && serie.repsMax !== serie.repsMin
        ? `${serie.repsMin}–${serie.repsMax}`
        : `${serie.repsMin}`;
    extras.push(`Obj ${rango}`);
  }
  if (serie.rir) {
    extras.push(`RIR ${serie.rir}`);
  }
  if (serie.estado === 'fallo') {
    extras.push('Fallo');
  }

  const texto = [base, ...extras].filter(Boolean).join(' · ');
  const tieneContenido = Boolean(
    texto || serie.completado || serie.nota || carga || serie.cargaI
  );
  return {
    texto: texto || (serie.completado ? 'Completada' : 'Pendiente'),
    tieneContenido,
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
                    const seriesFormateadas = ej.series.map((serie) =>
                      formatearResumenSerie(serie, ej.esUnilateral)
                    );
                    const mostrarSeries = seriesFormateadas.some((item) => item.tieneContenido);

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
                            <View style={styles.setsChipsWrap}>
                              {ej.series.map((serie, sIdx) => {
                                const info = seriesFormateadas[sIdx];
                                const esNoHecha = serie.estado === 'no_hecha';
                                const esFallo = serie.estado === 'fallo';
                                const estaCompletada =
                                  Boolean(serie.completado) && !esNoHecha;
                                return (
                                  <View
                                    key={`${ej.id}-chip-${sIdx}`}
                                    style={[
                                      styles.setChip,
                                      estaCompletada && styles.setChipDone,
                                      esFallo && styles.setChipFallo,
                                      esNoHecha && styles.setChipNoHecha,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.setChipIndex,
                                        estaCompletada && styles.setChipIndexDone,
                                        esFallo && styles.setChipIndexFallo,
                                      ]}
                                    >
                                      {ej.esCardio ? `Sp${sIdx + 1}` : `S${sIdx + 1}`}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.setChipText,
                                        estaCompletada && styles.setChipTextDone,
                                        esNoHecha && styles.setChipTextNoHecha,
                                      ]}
                                    >
                                      {info.texto}
                                    </Text>
                                  </View>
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
