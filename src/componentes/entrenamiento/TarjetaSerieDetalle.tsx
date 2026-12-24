import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fuentes, noir } from '../../constantes/colores';
import type { CargaSerie, DiscoPorLado, TipoSerieRegistro } from '../../tipos';
import {
  calcular1RMEstimado,
  estadoRangoRepeticiones,
} from '../../utilidades/calculadoraFuerza';
import {
  formatearIntensidadCardio,
  formatearNumeroCardio,
  formatearTiempoCardioCompacto,
  obtenerZonaIntensidad,
} from '../../utilidades/cardio';

export type DropVisual = {
  orden: number;
  kg: number;
  reps: number;
  rir?: number | null;
};

export type DatosSerieVisual = {
  setNum: number;
  esUnilateral?: boolean;
  esCardio?: boolean;
  tipo?: TipoSerieRegistro;
  estado?: 'normal' | 'fallo' | 'no_hecha';
  completado?: boolean;
  pesoD: number;
  placasD?: number;
  repsD: number;
  pesoI?: number;
  placasI?: number;
  repsI?: number;
  rir?: number | null;
  rirTexto?: string;
  repsMin?: number | null;
  repsMax?: number | null;
  repsParciales?: number;
  esDropset?: boolean;
  esRestPause?: boolean;
  drops?: DropVisual[];
  carga?: CargaSerie | null;
  cargaI?: CargaSerie | null;
  nota?: string;
  // Cardio
  tiempoCardio?: string;
  tiempoMin?: number;
  velocidad?: number;
  distancia?: number;
  ritmo?: string;
  nivelCardio?: number;
  intensidad?: string;
};

type Props = {
  serie: DatosSerieVisual;
  variante?: 'detallado' | 'compacto';
  esMejorSerie?: boolean;
  ratioCarga?: number;
  convertirPlacasKg?: boolean;
  kgPorPlaca?: number | null;
};

function formatearNum(valor: number, decimales = 1): string {
  if (!Number.isFinite(valor)) return '0';
  const factor = 10 ** decimales;
  const red = Math.round(valor * factor) / factor;
  return Number.isInteger(red)
    ? String(red)
    : red.toFixed(decimales).replace('.', ',');
}

function parsearRirNumerico(rir?: number | null, rirTexto?: string): number | null {
  if (typeof rir === 'number' && Number.isFinite(rir)) return rir;
  const raw = (rirTexto || '').trim().replace(',', '.');
  if (!raw) return null;
  const match = raw.match(/^\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function obtenerEtiquetaRir(
  rir?: number | null,
  rirTexto?: string
): { texto: string; color: string; bg: string; border: string } | null {
  const textoBase = (rirTexto || '').trim();
  const num = parsearRirNumerico(rir, rirTexto);
  const etiqueta =
    textoBase.length > 0
      ? `RIR ${textoBase}`
      : num !== null
      ? `RIR ${formatearNum(num, 1)}`
      : '';
  if (!etiqueta) return null;

  if (num !== null && num <= 0) {
    return {
      texto: etiqueta,
      color: '#FF9B71',
      bg: 'rgba(255, 130, 86, 0.12)',
      border: 'rgba(255, 130, 86, 0.32)',
    };
  }
  if (num !== null && num <= 1.5) {
    return {
      texto: etiqueta,
      color: noir.champagne,
      bg: 'rgba(255, 209, 102, 0.1)',
      border: 'rgba(255, 209, 102, 0.28)',
    };
  }
  if (num !== null && num <= 2.5) {
    return {
      texto: etiqueta,
      color: noir.info,
      bg: 'rgba(92, 200, 255, 0.1)',
      border: 'rgba(92, 200, 255, 0.26)',
    };
  }
  return {
    texto: etiqueta,
    color: noir.platinum,
    bg: 'rgba(255, 255, 255, 0.05)',
    border: 'rgba(255, 255, 255, 0.11)',
  };
}

function listarDiscosOrdenados(discos?: readonly DiscoPorLado[]): string[] {
  if (!discos || discos.length === 0) return [];
  return discos
    .filter((d) => d.cantidadPorLado > 0 && d.disco > 0)
    .slice()
    .sort((a, b) => b.disco - a.disco)
    .map((d) =>
      d.cantidadPorLado > 1
        ? `${d.cantidadPorLado}×${formatearNum(d.disco, 2)}`
        : formatearNum(d.disco, 2)
    );
}

function ChipDiscos({
  discos,
  prefijo,
  esCompacto,
}: {
  discos: readonly DiscoPorLado[];
  prefijo?: string;
  esCompacto: boolean;
}) {
  const piezas = listarDiscosOrdenados(discos);
  if (piezas.length === 0) return null;
  return (
    <View style={styles.discosRow}>
      {Boolean(prefijo) && (
        <Text style={styles.discosPrefix}>{prefijo}</Text>
      )}
      {piezas.map((p, idx) => (
        <View
          key={`${prefijo || 'b'}-d-${idx}`}
          style={[styles.discoPill, esCompacto && styles.discoPillCompact]}
        >
          <Text style={[styles.discoPillText, esCompacto && styles.discoPillTextCompact]}>
            {p}
          </Text>
        </View>
      ))}
      <Text style={styles.discosSuffix}>/lado</Text>
    </View>
  );
}

export const TarjetaSerieDetalle = React.memo(function TarjetaSerieDetalle({
  serie,
  variante = 'detallado',
  esMejorSerie = false,
  ratioCarga = 0,
  convertirPlacasKg = false,
  kgPorPlaca = null,
}: Props) {
  const esCompacto = variante === 'compacto';
  const esNoHecha = serie.estado === 'no_hecha';
  const esFallo = serie.estado === 'fallo';
  const esCalentamiento = serie.tipo === 'calentamiento';
  const esIntervalo = serie.tipo === 'intervalo';
  const estaCompletada = Boolean(serie.completado) && !esNoHecha;
  const esPlacas =
    serie.carga?.tipo === 'placas' ||
    (serie.placasD || 0) > 0 ||
    (serie.esUnilateral && (serie.placasI || 0) > 0);
  const esDiscos =
    serie.carga?.tipo === 'discos_barra' || serie.carga?.tipo === 'discos_maquina';
  const mostrarKgDesdePlacas = Boolean(convertirPlacasKg && kgPorPlaca && kgPorPlaca > 0);

  const placasD = serie.carga?.tipo === 'placas'
    ? Math.max(0, Math.floor(serie.carga.placas || 0))
    : Math.max(0, Math.floor(serie.placasD || 0));
  const placasI = serie.esUnilateral
    ? serie.cargaI?.tipo === 'placas'
      ? Math.max(0, Math.floor(serie.cargaI.placas || 0))
      : Math.max(0, Math.floor(serie.placasI || 0))
    : 0;

  const pesoD = serie.pesoD > 0 ? serie.pesoD : esPlacas && kgPorPlaca ? placasD * kgPorPlaca : 0;
  const pesoI = serie.esUnilateral
    ? (serie.pesoI || 0) > 0
      ? (serie.pesoI || 0)
      : esPlacas && kgPorPlaca
      ? placasI * kgPorPlaca
      : 0
    : 0;

  const rirNum = parsearRirNumerico(serie.rir, serie.rirTexto);
  // Evitar duplicación: cuando la serie está marcada al fallo, no repetir "RIR 0".
  const mostrarRir = !esNoHecha && !(esFallo && (rirNum === null || rirNum <= 0));
  const infoRir = mostrarRir ? obtenerEtiquetaRir(serie.rir, serie.rirTexto) : null;

  const dropsOrdenados = (serie.drops || [])
    .filter((d) => d.kg > 0 || d.reps > 0)
    .slice()
    .sort((a, b) => a.orden - b.orden);
  const tieneDrops = Boolean(serie.esDropset || dropsOrdenados.length > 0);

  const ratioClamped = Math.max(0, Math.min(1, Number.isFinite(ratioCarga) ? ratioCarga : 0));

  // Color de acento del indicador izquierdo
  const badgeStyle = esNoHecha
    ? styles.indexBadgeMuted
    : esCalentamiento
    ? styles.indexBadgeWarmup
    : esIntervalo
    ? styles.indexBadgeInterval
    : esMejorSerie
    ? styles.indexBadgeTop
    : estaCompletada
    ? styles.indexBadgeDone
    : styles.indexBadgeIdle;

  const badgeTextColor = esNoHecha
    ? noir.muted2
    : esCalentamiento
    ? noir.champagne
    : esIntervalo
    ? noir.info
    : esMejorSerie
    ? noir.champagne
    : estaCompletada
    ? noir.mint
    : noir.muted;

  const badgeLabel = esNoHecha
    ? '✕'
    : esCalentamiento
    ? 'W'
    : esIntervalo
    ? 'INT'
    : String(serie.setNum).padStart(2, '0');

  // Render Cardio
  if (serie.esCardio) {
    const zona = obtenerZonaIntensidad(serie.intensidad);
    const duracion =
      (serie.tiempoMin || 0) > 0
        ? formatearTiempoCardioCompacto(serie.tiempoMin || 0)
        : serie.tiempoCardio
        ? serie.tiempoCardio.includes(':')
          ? serie.tiempoCardio
          : `${serie.tiempoCardio} min`
        : '';
    const metricas: string[] = [];
    if ((serie.distancia || 0) > 0) {
      metricas.push(`${formatearNumeroCardio(serie.distancia || 0, 2)} km`);
    }
    if ((serie.velocidad || 0) > 0) {
      metricas.push(`${formatearNumeroCardio(serie.velocidad || 0)} km/h`);
    }
    if (serie.ritmo) metricas.push(`${serie.ritmo}/km`);
    if ((serie.nivelCardio || 0) > 0) metricas.push(`Nv ${serie.nivelCardio}`);

    return (
      <View
        style={[
          styles.card,
          esCompacto && styles.cardCompact,
          esNoHecha && styles.cardNoHecha,
          zona && !esNoHecha && { borderColor: `${zona.color}33` },
        ]}
      >
        <View style={styles.mainRow}>
          <View style={[styles.indexBadge, esCompacto && styles.indexBadgeCompact, badgeStyle]}>
            <Text
              style={[
                styles.indexBadgeText,
                esCompacto && styles.indexBadgeTextCompact,
                { color: badgeTextColor },
                esIntervalo && styles.indexBadgeTextTiny,
              ]}
            >
              {badgeLabel}
            </Text>
          </View>

          <View style={styles.centerBlock}>
            <View style={styles.loadLine}>
              <Text
                style={[
                  styles.primaryNumber,
                  esCompacto && styles.primaryNumberCompact,
                  esNoHecha && styles.mutedStrike,
                ]}
              >
                {esNoHecha ? 'No realizado' : duracion || 'Sin tiempo'}
              </Text>
              {!esNoHecha && metricas.length > 0 && (
                <Text style={[styles.cardioMetricsText, esCompacto && styles.cardioMetricsCompact]}>
                  {metricas.join(' · ')}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.rightBlock}>
            {!esNoHecha && Boolean(serie.intensidad) && (
              <View
                style={[
                  styles.pill,
                  zona
                    ? {
                        backgroundColor: `${zona.color}1C`,
                        borderColor: `${zona.color}55`,
                      }
                    : styles.pillNeutral,
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: zona ? zona.color : noir.platinum },
                  ]}
                >
                  {formatearIntensidadCardio(serie.intensidad, true)}
                </Text>
              </View>
            )}
            <Ionicons
              name={
                esNoHecha
                  ? 'remove-circle-outline'
                  : estaCompletada
                  ? 'checkmark-circle'
                  : 'ellipse-outline'
              }
              size={esCompacto ? 14 : 16}
              color={esNoHecha ? noir.muted2 : estaCompletada ? noir.mint : noir.muted2}
            />
          </View>
        </View>

        {Boolean(serie.nota) && (
          <View style={styles.noteRow}>
            <Ionicons name="chatbubble-ellipses-outline" size={10} color={noir.champagne} />
            <Text style={styles.noteText} numberOfLines={2}>
              {serie.nota}
            </Text>
          </View>
        )}

        {!esNoHecha && ratioClamped > 0 && (
          <View style={styles.ratioTrack}>
            <View
              style={[
                styles.ratioFill,
                {
                  width: `${Math.round(ratioClamped * 100)}%`,
                  backgroundColor: zona ? zona.color : noir.info,
                },
              ]}
            />
          </View>
        )}
      </View>
    );
  }

  // Cálculo de 1RM estimado (solo para vista detallada en series efectivas con carga)
  const e1rmData = (() => {
    if (esCompacto || esNoHecha || esCalentamiento) return null;
    if (esPlacas && !mostrarKgDesdePlacas) {
      const estD = calcular1RMEstimado(placasD, serie.repsD);
      const estI = serie.esUnilateral ? calcular1RMEstimado(placasI, serie.repsI || 0) : null;
      const mejor = Math.max(estD || 0, estI || 0);
      return mejor > 0 ? { valor: mejor, unidad: 'pl' } : null;
    }
    const estD = calcular1RMEstimado(pesoD, serie.repsD);
    const estI = serie.esUnilateral ? calcular1RMEstimado(pesoI, serie.repsI || 0) : null;
    const mejor = Math.max(estD || 0, estI || 0);
    return mejor > 0 ? { valor: mejor, unidad: 'kg' } : null;
  })();

  // Rango objetivo y su estado
  const repsParaRango = serie.esUnilateral
    ? Math.max(serie.repsD, serie.repsI || 0)
    : serie.repsD;
  const tieneRangoObjetivo = Boolean(serie.repsMin && serie.repsMax);
  const estadoRango = tieneRangoObjetivo
    ? estadoRangoRepeticiones(repsParaRango, serie.repsMin || undefined, serie.repsMax || undefined)
    : null;
  const textoRango = tieneRangoObjetivo
    ? `Obj ${serie.repsMin}${serie.repsMax === serie.repsMin ? '' : `–${serie.repsMax}`}`
    : '';
  const colorRango =
    estadoRango === 'en_rango'
      ? { color: noir.mint, bg: 'rgba(63, 242, 176, 0.08)', border: 'rgba(63, 242, 176, 0.25)' }
      : estadoRango === 'sobre'
      ? { color: noir.info, bg: 'rgba(92, 200, 255, 0.09)', border: 'rgba(92, 200, 255, 0.28)' }
      : estadoRango === 'bajo'
      ? { color: '#FF9B71', bg: 'rgba(255, 130, 86, 0.09)', border: 'rgba(255, 130, 86, 0.26)' }
      : { color: noir.muted, bg: 'rgba(255, 255, 255, 0.04)', border: 'rgba(255, 255, 255, 0.09)' };

  // Unilateral: detección de asimetría entre D e I
  const hayAsimetria = Boolean(
    serie.esUnilateral &&
      !esNoHecha &&
      ((serie.repsD > 0 && (serie.repsI || 0) > 0 && serie.repsD !== (serie.repsI || 0)) ||
        (esPlacas
          ? placasD > 0 && placasI > 0 && placasD !== placasI
          : pesoD > 0 && pesoI > 0 && Math.abs(pesoD - pesoI) >= 0.5))
  );

  // Detalle secundario de carga (placas <-> kg equivalente)
  const equivalenciaPlacas = (() => {
    if (!esPlacas || esNoHecha) return '';
    if (mostrarKgDesdePlacas) {
      if (serie.esUnilateral) {
        return `${placasD} pl D · ${placasI} pl I`;
      }
      return `${placasD} ${placasD === 1 ? 'placa' : 'placas'}`;
    }
    if (pesoD > 0) {
      if (serie.esUnilateral && pesoI > 0 && Math.abs(pesoI - pesoD) >= 0.1) {
        return `≈ ${formatearNum(pesoD)} kg D · ${formatearNum(pesoI)} kg I`;
      }
      return `≈ ${formatearNum(pesoD)} kg`;
    }
    return '';
  })();

  const renderCargaYReps = (
    peso: number,
    placas: number,
    reps: number,
    compacto = esCompacto
  ) => {
    const usarPl = esPlacas && !mostrarKgDesdePlacas;
    const valorCarga = usarPl ? placas : peso;
    const unidad = usarPl ? 'pl' : 'kg';
    const tieneCarga = valorCarga > 0;
    const tieneReps = reps > 0;

    if (!tieneCarga && !tieneReps) {
      return <Text style={[styles.primaryNumber, compacto && styles.primaryNumberCompact, styles.mutedText]}>—</Text>;
    }
    if (!tieneCarga && tieneReps) {
      return (
        <View style={styles.pairInline}>
          <Text style={[styles.primaryNumber, compacto && styles.primaryNumberCompact, esNoHecha && styles.mutedStrike]}>
            {reps}
          </Text>
          <Text style={[styles.unitText, compacto && styles.unitTextCompact]}>reps</Text>
        </View>
      );
    }
    return (
      <View style={styles.pairInline}>
        <Text style={[styles.primaryNumber, compacto && styles.primaryNumberCompact, esNoHecha && styles.mutedStrike]}>
          {formatearNum(valorCarga, usarPl ? 0 : 1)}
        </Text>
        <Text style={[styles.unitText, compacto && styles.unitTextCompact]}>{unidad}</Text>
        {tieneReps && (
          <>
            <Text style={[styles.timesGlyph, compacto && styles.timesGlyphCompact]}>×</Text>
            <Text style={[styles.primaryNumber, compacto && styles.primaryNumberCompact, esNoHecha && styles.mutedStrike]}>
              {reps}
            </Text>
          </>
        )}
      </View>
    );
  };

  const ratioColor = esMejorSerie
    ? noir.champagne
    : esFallo
    ? '#FF9B71'
    : esCalentamiento
    ? 'rgba(255, 209, 102, 0.5)'
    : noir.mint;

  const baseDropKg = pesoD > 0 ? pesoD : 0;

  return (
    <View
      style={[
        styles.card,
        esCompacto && styles.cardCompact,
        esMejorSerie && !esNoHecha && styles.cardTop,
        esFallo && !esMejorSerie && !esNoHecha && styles.cardFallo,
        esCalentamiento && !esNoHecha && styles.cardWarmup,
        esNoHecha && styles.cardNoHecha,
      ]}
    >
      {/* Fila principal */}
      <View style={styles.mainRow}>
        {/* Badge izquierdo de índice/tipo */}
        <View style={[styles.indexBadge, esCompacto && styles.indexBadgeCompact, badgeStyle]}>
          <Text
            style={[
              styles.indexBadgeText,
              esCompacto && styles.indexBadgeTextCompact,
              { color: badgeTextColor },
              esIntervalo && styles.indexBadgeTextTiny,
            ]}
          >
            {badgeLabel}
          </Text>
        </View>

        {/* Bloque central: carga × reps + parciales + unilateral + discos */}
        <View style={styles.centerBlock}>
          {serie.esUnilateral ? (
            <View style={styles.unilateralWrap}>
              <View style={styles.sideChip}>
                <View style={[styles.sideDot, styles.sideDotD]}>
                  <Text style={styles.sideDotTextD}>D</Text>
                </View>
                {renderCargaYReps(pesoD, placasD, serie.repsD, true)}
              </View>
              <View style={styles.sideChip}>
                <View style={[styles.sideDot, styles.sideDotI]}>
                  <Text style={styles.sideDotTextI}>I</Text>
                </View>
                {renderCargaYReps(pesoI, placasI, serie.repsI || 0, true)}
              </View>
              {(serie.repsParciales || 0) > 0 && !esNoHecha && (
                <View style={styles.partialPill}>
                  <Text style={styles.partialPillText}>+{serie.repsParciales}p</Text>
                </View>
              )}
              {hayAsimetria && (
                <View style={styles.asymmetryPill}>
                  <Text style={styles.asymmetryPillText}>Δ D/I</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.loadLine}>
              {renderCargaYReps(pesoD, placasD, serie.repsD)}
              {(serie.repsParciales || 0) > 0 && !esNoHecha && (
                <View style={styles.partialPill}>
                  <Text style={styles.partialPillText}>+{serie.repsParciales}p</Text>
                </View>
              )}
              {!esCompacto && tieneRangoObjetivo && !esNoHecha && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: colorRango.bg, borderColor: colorRango.border },
                  ]}
                >
                  <Text style={[styles.pillText, { color: colorRango.color }]}>
                    {textoRango}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Sub-fila: equivalencia placas <-> kg, discos o rango en modo compacto */}
          {((Boolean(equivalenciaPlacas)) ||
            (esDiscos && (serie.carga?.discosPorLado?.length || 0) > 0) ||
            (esCompacto && tieneRangoObjetivo && !esNoHecha) ||
            (serie.esUnilateral && !esCompacto && tieneRangoObjetivo && !esNoHecha)) && (
            <View style={styles.metaSubRow}>
              {Boolean(equivalenciaPlacas) && (
                <Text style={styles.metaSubText}>{equivalenciaPlacas}</Text>
              )}
              {esDiscos && serie.carga && (serie.carga.discosPorLado?.length || 0) > 0 && (
                <ChipDiscos
                  discos={serie.carga.discosPorLado || []}
                  prefijo={serie.esUnilateral ? 'D:' : undefined}
                  esCompacto={esCompacto}
                />
              )}
              {esDiscos &&
                serie.esUnilateral &&
                serie.cargaI &&
                (serie.cargaI.discosPorLado?.length || 0) > 0 && (
                  <ChipDiscos
                    discos={serie.cargaI.discosPorLado || []}
                    prefijo="I:"
                    esCompacto={esCompacto}
                  />
                )}
              {(esCompacto || serie.esUnilateral) && tieneRangoObjetivo && !esNoHecha && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: colorRango.bg, borderColor: colorRango.border },
                  ]}
                >
                  <Text style={[styles.pillText, { color: colorRango.color }]}>
                    {textoRango}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Bloque derecho: badges de intensidad + e1RM + check */}
        <View style={styles.rightBlock}>
          <View style={styles.badgesCol}>
            <View style={styles.badgesInline}>
              {esMejorSerie && !esNoHecha && !esCompacto && (
                <View style={[styles.pill, styles.pillTop]}>
                  <Ionicons name="star" size={8} color={noir.champagne} />
                  <Text style={[styles.pillText, { color: noir.champagne }]}>TOP</Text>
                </View>
              )}
              {esFallo && !esNoHecha && (
                <View style={[styles.pill, styles.pillFallo]}>
                  <Ionicons name="flame" size={9} color="#FF9B71" />
                  <Text style={[styles.pillText, { color: '#FF9B71' }]}>FALLO</Text>
                </View>
              )}
              {infoRir && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: infoRir.bg, borderColor: infoRir.border },
                  ]}
                >
                  <Text style={[styles.pillText, { color: infoRir.color }]}>
                    {infoRir.texto}
                  </Text>
                </View>
              )}
              {serie.esRestPause && !esNoHecha && (
                <View style={[styles.pill, styles.pillRestPause]}>
                  <Text style={[styles.pillText, { color: noir.lavender }]}>
                    RP
                  </Text>
                </View>
              )}
              {tieneDrops && !esNoHecha && (
                <View style={[styles.pill, styles.pillDrop]}>
                  <Text style={[styles.pillText, { color: noir.info }]}>
                    {dropsOrdenados.length > 0 ? `DROP ×${dropsOrdenados.length}` : 'DROP'}
                  </Text>
                </View>
              )}
              {esNoHecha && (
                <View style={[styles.pill, styles.pillNeutral]}>
                  <Text style={[styles.pillText, { color: noir.muted2 }]}>OMITIDA</Text>
                </View>
              )}
            </View>
            {e1rmData && (
              <Text style={styles.e1rmText}>
                1RM ~{formatearNum(e1rmData.valor)} {e1rmData.unidad}
              </Text>
            )}
          </View>

          <Ionicons
            name={
              esNoHecha
                ? 'remove-circle-outline'
                : estaCompletada
                ? 'checkmark-circle'
                : 'ellipse-outline'
            }
            size={esCompacto ? 14 : 16}
            color={esNoHecha ? noir.muted2 : estaCompletada ? noir.mint : noir.muted2}
          />
        </View>
      </View>

      {/* Cascada vertical de Dropsets */}
      {dropsOrdenados.length > 0 && !esNoHecha && (
        <View style={[styles.dropsTree, esCompacto && styles.dropsTreeCompact]}>
          {dropsOrdenados.map((drop, dIdx) => {
            const refPrevio = dIdx === 0 ? baseDropKg : dropsOrdenados[dIdx - 1].kg;
            const deltaKg =
              refPrevio > 0 && drop.kg > 0 && drop.kg < refPrevio
                ? Math.round((drop.kg - refPrevio) * 10) / 10
                : null;
            const dropRir = drop.rir != null ? obtenerEtiquetaRir(drop.rir) : null;
            return (
              <View key={`drop-${serie.setNum}-${drop.orden}-${dIdx}`} style={styles.dropRow}>
                <View style={styles.dropConnector} />
                <View style={styles.dropTag}>
                  <Text style={styles.dropTagText}>D{drop.orden}</Text>
                </View>
                <Text style={styles.dropValue}>
                  {drop.kg > 0 ? `${formatearNum(drop.kg)} kg` : '—'}
                  {drop.reps > 0 ? ` × ${drop.reps}` : ''}
                </Text>
                {deltaKg !== null && (
                  <Text style={styles.dropDelta}>
                    {formatearNum(deltaKg)} kg
                  </Text>
                )}
                {dropRir && (
                  <View
                    style={[
                      styles.pill,
                      styles.pillDropRir,
                      { backgroundColor: dropRir.bg, borderColor: dropRir.border },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: dropRir.color }]}>
                      {dropRir.texto}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Nota por serie */}
      {Boolean(serie.nota) && (
        <View style={styles.noteRow}>
          <Ionicons name="chatbubble-ellipses-outline" size={10} color={noir.champagne} />
          <Text style={styles.noteText} numberOfLines={2}>
            {serie.nota}
          </Text>
        </View>
      )}

      {/* Barra relativa de intensidad/carga (2 px) */}
      {!esNoHecha && ratioClamped > 0 && (
        <View style={styles.ratioTrack}>
          <View
            style={[
              styles.ratioFill,
              {
                width: `${Math.max(6, Math.round(ratioClamped * 100))}%`,
                backgroundColor: ratioColor,
              },
            ]}
          />
        </View>
      )}
    </View>
  );
});

export function ResumenTecnicasSesion({
  series,
  esCardio = false,
}: {
  series: readonly DatosSerieVisual[];
  esCardio?: boolean;
}) {
  if (series.length === 0) return null;

  const chips: { key: string; texto: string; color: string; bg: string; border: string }[] = [];

  if (esCardio) {
    const intervalos = series.filter(
      (s) => s.estado !== 'no_hecha' && s.tipo === 'intervalo'
    ).length;
    const calent = series.filter(
      (s) => s.estado !== 'no_hecha' && s.tipo === 'calentamiento'
    ).length;
    if (calent > 0) {
      chips.push({
        key: 'cal',
        texto: `${calent} Calent.`,
        color: noir.champagne,
        bg: 'rgba(255, 209, 102, 0.08)',
        border: 'rgba(255, 209, 102, 0.22)',
      });
    }
    if (intervalos > 0) {
      chips.push({
        key: 'int',
        texto: `${intervalos} ${intervalos === 1 ? 'Intervalo' : 'Intervalos'}`,
        color: noir.info,
        bg: 'rgba(92, 200, 255, 0.08)',
        border: 'rgba(92, 200, 255, 0.22)',
      });
    }
  } else {
    const calent = series.filter(
      (s) => s.estado !== 'no_hecha' && s.tipo === 'calentamiento'
    ).length;
    const efectivas = series.filter(
      (s) => s.estado !== 'no_hecha' && s.tipo !== 'calentamiento'
    ).length;
    const fallos = series.filter((s) => s.estado === 'fallo').length;
    const drops = series.filter(
      (s) => s.estado !== 'no_hecha' && (s.esDropset || (s.drops?.length || 0) > 0)
    ).length;
    const restPause = series.filter(
      (s) => s.estado !== 'no_hecha' && s.esRestPause
    ).length;
    const parciales = series.reduce(
      (acc, s) => acc + (s.estado === 'no_hecha' ? 0 : s.repsParciales || 0),
      0
    );
    const noHechas = series.filter((s) => s.estado === 'no_hecha').length;

    const hayTecnicas =
      calent > 0 || fallos > 0 || drops > 0 || restPause > 0 || parciales > 0 || noHechas > 0;
    if (!hayTecnicas) return null;

    if (calent > 0) {
      chips.push({
        key: 'cal',
        texto: `${calent} Calent.`,
        color: noir.champagne,
        bg: 'rgba(255, 209, 102, 0.08)',
        border: 'rgba(255, 209, 102, 0.22)',
      });
    }
    if (efectivas > 0 && calent > 0) {
      chips.push({
        key: 'efe',
        texto: `${efectivas} ${efectivas === 1 ? 'Efectiva' : 'Efectivas'}`,
        color: noir.mint,
        bg: 'rgba(63, 242, 176, 0.08)',
        border: 'rgba(63, 242, 176, 0.22)',
      });
    }
    if (fallos > 0) {
      chips.push({
        key: 'fal',
        texto: `${fallos} Fallo`,
        color: '#FF9B71',
        bg: 'rgba(255, 130, 86, 0.1)',
        border: 'rgba(255, 130, 86, 0.26)',
      });
    }
    if (drops > 0) {
      chips.push({
        key: 'drp',
        texto: `${drops} Drop`,
        color: noir.info,
        bg: 'rgba(92, 200, 255, 0.09)',
        border: 'rgba(92, 200, 255, 0.25)',
      });
    }
    if (restPause > 0) {
      chips.push({
        key: 'rp',
        texto: `${restPause} Rest-Pause`,
        color: noir.lavender,
        bg: 'rgba(179, 148, 255, 0.1)',
        border: 'rgba(179, 148, 255, 0.26)',
      });
    }
    if (parciales > 0) {
      chips.push({
        key: 'par',
        texto: `+${parciales}p parciales`,
        color: noir.champagne,
        bg: 'rgba(255, 209, 102, 0.08)',
        border: 'rgba(255, 209, 102, 0.22)',
      });
    }
    if (noHechas > 0) {
      chips.push({
        key: 'nh',
        texto: `${noHechas} Omitida${noHechas === 1 ? '' : 's'}`,
        color: noir.muted2,
        bg: 'rgba(255, 255, 255, 0.03)',
        border: 'rgba(255, 255, 255, 0.09)',
      });
    }
  }

  if (chips.length === 0) return null;

  return (
    <View style={styles.summaryStrip}>
      {chips.map((chip) => (
        <View
          key={chip.key}
          style={[
            styles.summaryChip,
            { backgroundColor: chip.bg, borderColor: chip.border },
          ]}
        >
          <Text style={[styles.summaryChipText, { color: chip.color }]}>
            {chip.texto}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 10,
    gap: 6,
  },
  cardCompact: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 8,
    gap: 5,
  },
  cardTop: {
    backgroundColor: 'rgba(255, 209, 102, 0.045)',
    borderColor: 'rgba(255, 209, 102, 0.24)',
  },
  cardFallo: {
    backgroundColor: 'rgba(255, 130, 86, 0.035)',
    borderColor: 'rgba(255, 130, 86, 0.2)',
  },
  cardWarmup: {
    backgroundColor: 'rgba(255, 255, 255, 0.018)',
    borderColor: 'rgba(255, 209, 102, 0.14)',
  },
  cardNoHecha: {
    opacity: 0.52,
    backgroundColor: 'rgba(255, 255, 255, 0.012)',
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },

  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  indexBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexBadgeCompact: {
    width: 24,
    height: 24,
    borderRadius: 7,
  },
  indexBadgeIdle: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  indexBadgeDone: {
    backgroundColor: 'rgba(63, 242, 176, 0.08)',
    borderColor: 'rgba(63, 242, 176, 0.3)',
  },
  indexBadgeTop: {
    backgroundColor: 'rgba(255, 209, 102, 0.12)',
    borderColor: 'rgba(255, 209, 102, 0.42)',
  },
  indexBadgeWarmup: {
    backgroundColor: 'rgba(255, 209, 102, 0.09)',
    borderColor: 'rgba(255, 209, 102, 0.28)',
  },
  indexBadgeInterval: {
    backgroundColor: 'rgba(92, 200, 255, 0.1)',
    borderColor: 'rgba(92, 200, 255, 0.32)',
  },
  indexBadgeMuted: {
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  indexBadgeText: {
    fontFamily: fuentes.bold,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  indexBadgeTextCompact: {
    fontSize: 9.5,
  },
  indexBadgeTextTiny: {
    fontSize: 8,
    letterSpacing: -0.2,
  },

  centerBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  loadLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 5,
  },
  pairInline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  primaryNumber: {
    color: noir.text,
    fontFamily: fuentes.extraBold,
    fontSize: 15,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  primaryNumberCompact: {
    fontSize: 13,
    letterSpacing: -0.2,
  },
  unitText: {
    color: noir.muted,
    fontFamily: fuentes.semiBold,
    fontSize: 10,
  },
  unitTextCompact: {
    fontSize: 9,
  },
  timesGlyph: {
    color: 'rgba(255, 255, 255, 0.32)',
    fontFamily: fuentes.semiBold,
    fontSize: 12,
    marginHorizontal: 2,
  },
  timesGlyphCompact: {
    fontSize: 10.5,
    marginHorizontal: 1,
  },
  mutedStrike: {
    color: noir.muted2,
    textDecorationLine: 'line-through',
  },
  mutedText: {
    color: noir.muted2,
  },
  cardioMetricsText: {
    color: noir.platinum,
    fontFamily: fuentes.medium,
    fontSize: 11,
  },
  cardioMetricsCompact: {
    fontSize: 10,
  },

  unilateralWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  sideChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sideDot: {
    width: 15,
    height: 15,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideDotD: {
    backgroundColor: 'rgba(92, 200, 255, 0.16)',
  },
  sideDotI: {
    backgroundColor: 'rgba(179, 148, 255, 0.18)',
  },
  sideDotTextD: {
    color: noir.info,
    fontFamily: fuentes.extraBold,
    fontSize: 8.5,
  },
  sideDotTextI: {
    color: noir.lavender,
    fontFamily: fuentes.extraBold,
    fontSize: 8.5,
  },
  asymmetryPill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 130, 86, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 86, 0.3)',
  },
  asymmetryPillText: {
    color: '#FF9B71',
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },

  partialPill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 209, 102, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.32)',
    alignSelf: 'center',
  },
  partialPillText: {
    color: noir.champagne,
    fontFamily: fuentes.bold,
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },

  metaSubRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  metaSubText: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },

  discosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 3,
  },
  discosPrefix: {
    color: noir.muted,
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    marginRight: 1,
  },
  discoPill: {
    paddingHorizontal: 4.5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.065)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  discoPillCompact: {
    paddingHorizontal: 3.5,
  },
  discoPillText: {
    color: noir.platinum,
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },
  discoPillTextCompact: {
    fontSize: 8,
  },
  discosSuffix: {
    color: noir.muted2,
    fontFamily: fuentes.medium,
    fontSize: 8.5,
    marginLeft: 1,
  },

  rightBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  badgesCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  badgesInline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
    maxWidth: 155,
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  pillText: {
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
  pillTop: {
    backgroundColor: 'rgba(255, 209, 102, 0.12)',
    borderColor: 'rgba(255, 209, 102, 0.34)',
  },
  pillFallo: {
    backgroundColor: 'rgba(255, 130, 86, 0.12)',
    borderColor: 'rgba(255, 130, 86, 0.34)',
  },
  pillRestPause: {
    backgroundColor: 'rgba(179, 148, 255, 0.12)',
    borderColor: 'rgba(179, 148, 255, 0.32)',
  },
  pillDrop: {
    backgroundColor: 'rgba(92, 200, 255, 0.1)',
    borderColor: 'rgba(92, 200, 255, 0.28)',
  },
  pillDropRir: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  pillNeutral: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },

  e1rmText: {
    color: noir.muted2,
    fontFamily: fuentes.medium,
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },

  dropsTree: {
    marginLeft: 13,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(92, 200, 255, 0.32)',
    gap: 5,
    marginTop: 1,
  },
  dropsTreeCompact: {
    marginLeft: 11,
    paddingLeft: 10,
    gap: 4,
  },
  dropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dropConnector: {
    position: 'absolute',
    left: -12,
    width: 8,
    height: 1.5,
    backgroundColor: 'rgba(92, 200, 255, 0.32)',
  },
  dropTag: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    backgroundColor: 'rgba(92, 200, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.28)',
  },
  dropTagText: {
    color: noir.info,
    fontFamily: fuentes.extraBold,
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },
  dropValue: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  dropDelta: {
    color: '#FF9B71',
    fontFamily: fuentes.semiBold,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },

  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    paddingLeft: 37,
    paddingTop: 1,
  },
  noteText: {
    flex: 1,
    color: noir.champagne,
    fontFamily: fuentes.medium,
    fontSize: 9.5,
    fontStyle: 'italic',
    lineHeight: 13,
    opacity: 0.9,
  },

  ratioTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  ratioFill: {
    height: 2,
    borderTopRightRadius: 2,
    opacity: 0.65,
  },

  summaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  summaryChip: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  summaryChipText: {
    fontFamily: fuentes.bold,
    fontSize: 9,
    letterSpacing: 0.15,
    fontVariant: ['tabular-nums'],
  },
});
