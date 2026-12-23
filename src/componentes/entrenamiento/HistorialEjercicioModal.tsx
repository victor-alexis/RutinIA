import { styles } from './HistorialEjercicioModal.estilos';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { differenceInCalendarDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import {
  formatearDetalleCarga,
  leerPreferenciasCarga,
  normalizarNombreParaPreferencia,
} from '../../utilidades/cargasEjercicio';
import { vibrarBoton } from '../../utilidades/hapticos';
import {
  esNombreCardio, formatearIntensidadCardio, formatearTiempoCardioCompacto,
  formatearNumeroCardio,
} from '../../utilidades/cardio';
import {
  SesionHistorialEjercicio,
  SerieHistorialEjercicio,
  obtenerHistorialEjercicio,
} from '../../servicios/registros';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

type Props = {
  visible: boolean;
  nombreEjercicio: string;
  esCardio?: boolean;
  registroActualId?: string | null;
  onClose: () => void;
  onUsarSesion?: (sesion: SesionHistorialEjercicio) => void;
};

type UnidadSesion = 'kg' | 'placas' | 'reps';
type FiltroUnidad = 'todas' | 'placas' | 'kg';
type MetricaGrafica =
  | 'e1rm'
  | 'peso'
  | 'volumen'
  | 'e1rmPlacas'
  | 'placas'
  | 'volumenPlacas'
  | 'reps'
  | 'totalReps'
  | 'tiempoCardio'
  | 'cargaCardio'
  | 'intensidadCardio'
  | 'distanciaCardio'
  | 'velocidadCardio';

type SesionEvaluada = SesionHistorialEjercicio & {
  unidadEfectiva: UnidadSesion;
  pesoEfectivo: number;
  repsPesoEfectivo: number;
  e1RMEfectivo: number;
  volumenKgEfectivo: number;
  placasEfectivas: number;
  repsPlacasEfectivo: number;
  e1RMPlacasEfectivo: number;
  volumenPlacasEfectivo: number;
};

function calcularE1RM(valor: number, reps: number): number {
  if (valor <= 0 || reps <= 0) return 0;
  return valor * (1 + reps / 30);
}

function fechaComoDate(fecha: string): Date {
  return new Date(`${fecha}T12:00:00`);
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function formatearFecha(fecha: string): string {
  try {
    return capitalizar(
      format(fechaComoDate(fecha), 'EEE d MMM yyyy', { locale: es })
    );
  } catch {
    return fecha;
  }
}

function formatearFechaCorta(fecha: string): string {
  try {
    return format(fechaComoDate(fecha), 'd MMM', { locale: es });
  } catch {
    return fecha;
  }
}

function textoDiasRelativo(fecha: string): string {
  try {
    const dias = differenceInCalendarDays(new Date(), fechaComoDate(fecha));
    if (dias <= 0) return 'Hoy';
    if (dias === 1) return 'Ayer · Hace 1 día';
    return `Hace ${dias} días`;
  } catch {
    return '';
  }
}

function formatearNumero(valor: number, decimales = 1): string {
  if (!Number.isFinite(valor)) return '—';
  const redondeado = Math.round(valor * 10 ** decimales) / 10 ** decimales;
  return Number.isInteger(redondeado)
    ? String(redondeado)
    : redondeado.toFixed(decimales).replace('.', ',');
}

function formatearKg(valor: number, decimales = 1): string {
  return valor > 0 ? formatearNumero(valor, decimales) : '—';
}

function formatearCompacto(valor: number): string {
  if (valor <= 0) return '—';
  if (valor >= 1000) return `${formatearNumero(valor / 1000, 1)}k`;
  return formatearNumero(valor, 0);
}

function formatearSerie(kg: number, reps: number): string {
  if (kg > 0 && reps > 0) return `${formatearKg(kg)} kg × ${reps}`;
  if (reps > 0) return `${reps} reps`;
  if (kg > 0) return `${formatearKg(kg)} kg`;
  return '—';
}

function formatearSeriePlacas(placas: number, reps: number): string {
  if (placas > 0 && reps > 0) return `${placas} pl × ${reps}`;
  if (reps > 0) return `${reps} reps`;
  if (placas > 0) return `${placas} pl`;
  return '—';
}

/**
 * Resuelve las métricas efectivas de una sesión respetando tanto registros
 * en kilos como en placas (con o sin equivalencia kg/placa).
 */
function evaluarSesion(
  sesion: SesionHistorialEjercicio,
  convertirPlacasKg: boolean,
  kgPorPlaca: number | null
): SesionEvaluada {
  const tieneEquivalencia = convertirPlacasKg && Boolean(kgPorPlaca && kgPorPlaca > 0);
  let mejorPeso = sesion.mejorPeso;
  let repsMejorPeso = sesion.repsMejorPeso;
  let mejorE1RM = sesion.mejorE1RM;
  let volumenKg = sesion.volumenKg;

  if (tieneEquivalencia && sesion.usaPlacas && kgPorPlaca) {
    mejorPeso = 0;
    repsMejorPeso = 0;
    mejorE1RM = 0;
    volumenKg = 0;

    for (const serie of sesion.series) {
      if (serie.estado === 'no_hecha') continue;
      const pesoD = serie.pesoD > 0 ? serie.pesoD : serie.placasD * kgPorPlaca;
      const pesoI = sesion.esUnilateral
        ? serie.pesoI > 0
          ? serie.pesoI
          : serie.placasI * kgPorPlaca
        : 0;
      const volDrops = serie.drops.reduce(
        (acc, drop) => acc + drop.kg * drop.reps,
        0
      );
      volumenKg += pesoD * serie.repsD + pesoI * serie.repsI + volDrops;
      mejorE1RM = Math.max(
        mejorE1RM,
        calcularE1RM(pesoD, serie.repsD),
        calcularE1RM(pesoI, serie.repsI)
      );

      const lados = [
        { peso: pesoD, reps: serie.repsD },
        ...(sesion.esUnilateral ? [{ peso: pesoI, reps: serie.repsI }] : []),
      ];
      for (const lado of lados) {
        if (
          lado.peso > mejorPeso ||
          (lado.peso === mejorPeso && lado.reps > repsMejorPeso)
        ) {
          mejorPeso = lado.peso;
          repsMejorPeso = lado.reps;
        }
      }
    }
  }

  let unidadEfectiva: UnidadSesion = 'reps';
  if (tieneEquivalencia && mejorPeso > 0) {
    unidadEfectiva = 'kg';
  } else if (sesion.usaPlacas && sesion.mejorPlacas > 0) {
    unidadEfectiva = 'placas';
  } else if (mejorPeso > 0) {
    unidadEfectiva = 'kg';
  }

  return {
    ...sesion,
    unidadEfectiva,
    pesoEfectivo: mejorPeso,
    repsPesoEfectivo: repsMejorPeso,
    e1RMEfectivo: mejorE1RM,
    volumenKgEfectivo: volumenKg,
    placasEfectivas: sesion.mejorPlacas,
    repsPlacasEfectivo: sesion.repsMejorPlacas,
    e1RMPlacasEfectivo: sesion.mejorE1RMPlacas,
    volumenPlacasEfectivo: sesion.volumenPlacas,
  };
}

function valorProgresoComparable(sesion: SesionEvaluada, unidad: UnidadSesion): number {
  if (unidad === 'kg') {
    return sesion.e1RMEfectivo > 0 ? sesion.e1RMEfectivo : sesion.pesoEfectivo;
  }
  if (unidad === 'placas') {
    return sesion.e1RMPlacasEfectivo > 0
      ? sesion.e1RMPlacasEfectivo
      : sesion.placasEfectivas;
  }
  return sesion.mejorReps;
}

function mejorMarcaTexto(sesion: SesionEvaluada): string {
  if (sesion.esUnilateral) {
    let mejorD = 0;
    let repsD = 0;
    let mejorI = 0;
    let repsI = 0;
    for (const s of sesion.series) {
      if (s.estado === 'no_hecha') continue;
      if (sesion.unidadEfectiva === 'placas') {
        if (s.placasD > mejorD || (s.placasD === mejorD && s.repsD > repsD)) {
          mejorD = s.placasD;
          repsD = s.repsD;
        }
        if (s.placasI > mejorI || (s.placasI === mejorI && s.repsI > repsI)) {
          mejorI = s.placasI;
          repsI = s.repsI;
        }
      } else if (sesion.unidadEfectiva === 'kg') {
        const pD = s.pesoD > 0 ? s.pesoD : sesion.pesoEfectivo > 0 && s.placasD > 0 && sesion.placasEfectivas > 0
          ? (sesion.pesoEfectivo / sesion.placasEfectivas) * s.placasD
          : 0;
        const pI = s.pesoI > 0 ? s.pesoI : sesion.pesoEfectivo > 0 && s.placasI > 0 && sesion.placasEfectivas > 0
          ? (sesion.pesoEfectivo / sesion.placasEfectivas) * s.placasI
          : 0;
        if (pD > mejorD || (pD === mejorD && s.repsD > repsD)) {
          mejorD = pD;
          repsD = s.repsD;
        }
        if (pI > mejorI || (pI === mejorI && s.repsI > repsI)) {
          mejorI = pI;
          repsI = s.repsI;
        }
      }
    }
    if (sesion.unidadEfectiva === 'placas' && (mejorD > 0 || mejorI > 0)) {
      const txtD = formatearSeriePlacas(mejorD, repsD);
      const txtI = formatearSeriePlacas(mejorI, repsI);
      if (mejorD > 0 && mejorI > 0 && txtD !== txtI) return `D ${txtD} · I ${txtI}`;
      return `${mejorD > 0 ? txtD : txtI} (D/I)`;
    }
    if (sesion.unidadEfectiva === 'kg' && (mejorD > 0 || mejorI > 0)) {
      const txtD = formatearSerie(mejorD, repsD);
      const txtI = formatearSerie(mejorI, repsI);
      if (mejorD > 0 && mejorI > 0 && txtD !== txtI) return `D ${txtD} · I ${txtI}`;
      return `${mejorD > 0 ? txtD : txtI} (D/I)`;
    }
  }
  if (sesion.unidadEfectiva === 'placas') {
    return formatearSeriePlacas(sesion.placasEfectivas, sesion.repsPlacasEfectivo);
  }
  if (sesion.unidadEfectiva === 'kg') {
    return formatearSerie(sesion.pesoEfectivo, sesion.repsPesoEfectivo);
  }
  return sesion.mejorReps > 0 ? `${sesion.mejorReps} reps` : '—';
}

function calcularDeltaEntreSesiones(
  actual: SesionEvaluada,
  anterior: SesionEvaluada | null
): { texto: string; tono: 'pos' | 'neg' | 'neu' } | null {
  if (!anterior) return null;

  if (actual.unidadEfectiva !== anterior.unidadEfectiva) {
    const diffReps = actual.mejorReps - anterior.mejorReps;
    if (actual.mejorReps > 0 && anterior.mejorReps > 0 && diffReps !== 0) {
      return {
        texto: `${diffReps > 0 ? '+' : '-'}${Math.abs(diffReps)} reps vs. anterior`,
        tono: diffReps > 0 ? 'pos' : 'neg',
      };
    }
    return {
      texto:
        actual.unidadEfectiva === 'placas'
          ? 'En placas'
          : actual.unidadEfectiva === 'kg'
          ? 'En kg'
          : 'Solo reps',
      tono: 'neu',
    };
  }

  if (actual.unidadEfectiva === 'placas') {
    const diffPl = actual.placasEfectivas - anterior.placasEfectivas;
    const diffRepsMejor = actual.repsPlacasEfectivo - anterior.repsPlacasEfectivo;
    const diffE1RM = actual.e1RMPlacasEfectivo - anterior.e1RMPlacasEfectivo;
    if (diffPl !== 0) {
      const signoPl = `${diffPl > 0 ? '+' : '-'}${Math.abs(diffPl)} pl`;
      if (diffPl > 0 && diffRepsMejor < 0) {
        return {
          texto: `${signoPl} · ${diffRepsMejor} reps`,
          tono: diffE1RM >= 0 ? 'pos' : 'neu',
        };
      }
      if (diffPl > 0 && diffRepsMejor > 0) {
        return {
          texto: `${signoPl} · +${diffRepsMejor} reps`,
          tono: 'pos',
        };
      }
      return {
        texto: `${signoPl} vs. anterior`,
        tono: diffPl > 0 ? 'pos' : 'neg',
      };
    }
    if (diffRepsMejor !== 0) {
      return {
        texto: `${diffRepsMejor > 0 ? '+' : '-'}${Math.abs(diffRepsMejor)} reps vs. anterior`,
        tono: diffRepsMejor > 0 ? 'pos' : 'neg',
      };
    }
    const diffTot = actual.totalReps - anterior.totalReps;
    if (diffTot !== 0) {
      return {
        texto: `${diffTot > 0 ? '+' : '-'}${Math.abs(diffTot)} reps tot. vs. anterior`,
        tono: diffTot > 0 ? 'pos' : 'neg',
      };
    }
    return { texto: 'Igual que la anterior', tono: 'neu' };
  }

  if (actual.unidadEfectiva === 'kg') {
    const diffKg = actual.pesoEfectivo - anterior.pesoEfectivo;
    const diffRepsMejor = actual.repsPesoEfectivo - anterior.repsPesoEfectivo;
    const diffE1RM = actual.e1RMEfectivo - anterior.e1RMEfectivo;
    if (Math.abs(diffKg) >= 0.1) {
      const signoKg = `${diffKg > 0 ? '+' : '-'}${formatearNumero(Math.abs(diffKg), 1)} kg`;
      if (diffKg > 0 && diffRepsMejor < 0) {
        return {
          texto: `${signoKg} · ${diffRepsMejor} reps`,
          tono: diffE1RM >= 0 ? 'pos' : 'neu',
        };
      }
      if (diffKg > 0 && diffRepsMejor > 0) {
        return {
          texto: `${signoKg} · +${diffRepsMejor} reps`,
          tono: 'pos',
        };
      }
      return {
        texto: `${signoKg} vs. anterior`,
        tono: diffKg > 0 ? 'pos' : 'neg',
      };
    }
    if (diffRepsMejor !== 0) {
      return {
        texto: `${diffRepsMejor > 0 ? '+' : '-'}${Math.abs(diffRepsMejor)} reps vs. anterior`,
        tono: diffRepsMejor > 0 ? 'pos' : 'neg',
      };
    }
    const diffTot = actual.totalReps - anterior.totalReps;
    if (diffTot !== 0) {
      return {
        texto: `${diffTot > 0 ? '+' : '-'}${Math.abs(diffTot)} reps tot. vs. anterior`,
        tono: diffTot > 0 ? 'pos' : 'neg',
      };
    }
    return { texto: 'Igual que la anterior', tono: 'neu' };
  }

  const diffReps = actual.mejorReps - anterior.mejorReps;
  if (diffReps !== 0) {
    return {
      texto: `${diffReps > 0 ? '+' : '-'}${Math.abs(diffReps)} reps vs. anterior`,
      tono: diffReps > 0 ? 'pos' : 'neg',
    };
  }
  const diffTot = actual.totalReps - anterior.totalReps;
  if (diffTot !== 0) {
    return {
      texto: `${diffTot > 0 ? '+' : '-'}${Math.abs(diffTot)} reps tot. vs. anterior`,
      tono: diffTot > 0 ? 'pos' : 'neg',
    };
  }
  return { texto: 'Igual que la anterior', tono: 'neu' };
}

function valorMetrica(sesion: SesionEvaluada, metrica: MetricaGrafica): number {
  if (metrica === 'tiempoCardio') return sesion.tiempoTotalMin;
  if (metrica === 'cargaCardio') return sesion.cargaCardio;
  if (metrica === 'intensidadCardio') return sesion.intensidadMedia;
  if (metrica === 'distanciaCardio') return sesion.distanciaTotalKm;
  if (metrica === 'velocidadCardio') return sesion.velocidadMedia;
  if (metrica === 'peso') return sesion.pesoEfectivo;
  if (metrica === 'volumen') return sesion.volumenKgEfectivo;
  if (metrica === 'e1rm') return sesion.e1RMEfectivo;
  if (metrica === 'placas') return sesion.placasEfectivas;
  if (metrica === 'volumenPlacas') return sesion.volumenPlacasEfectivo;
  if (metrica === 'e1rmPlacas') return sesion.e1RMPlacasEfectivo;
  if (metrica === 'reps') return sesion.mejorReps;
  return sesion.totalReps;
}

// ── Gráfico de Evolución Compacto (Kilos, Placas y Repeticiones) ────────────
function GraficoEvolucion({
  sesiones,
  metrica,
  unidad,
}: {
  sesiones: SesionEvaluada[];
  metrica: MetricaGrafica;
  unidad: string;
}) {
  const [ancho, setAncho] = useState(0);
  const alto = 112;
  const puntos = useMemo(
    () =>
      sesiones
        .map((sesion) => ({
          fecha: sesion.fecha,
          valor: valorMetrica(sesion, metrica),
        }))
        .filter((punto) => punto.valor > 0),
    [sesiones, metrica]
  );

  if (puntos.length === 0) {
    return (
      <View style={styles.chartEmpty}>
        <Ionicons name="analytics-outline" size={18} color={noir.muted2} />
        <Text style={styles.chartEmptyText}>
          Aún no hay suficientes registros para esta métrica.
        </Text>
      </View>
    );
  }

  const valores = puntos.map((punto) => punto.valor);
  const maximo = Math.max(...valores);
  const minimo = Math.min(...valores);
  const rango = maximo - minimo;
  const paddingX = 10;
  const paddingY = 12;

  const x = (indice: number) => {
    if (puntos.length === 1) return ancho / 2;
    return paddingX + (indice / (puntos.length - 1)) * (ancho - paddingX * 2);
  };

  const y = (valor: number) => {
    if (rango <= 0) return alto / 2;
    return paddingY + (1 - (valor - minimo) / rango) * (alto - paddingY * 2);
  };

  const linePath = puntos
    .map(
      (punto, indice) =>
        `${indice === 0 ? 'M' : 'L'} ${x(indice)} ${y(punto.valor)}`
    )
    .join(' ');

  const areaPath =
    puntos.length > 1
      ? `${linePath} L ${x(puntos.length - 1)} ${alto - 2} L ${x(
          0
        )} ${alto - 2} Z`
      : '';

  return (
    <View>
      <View style={styles.chartScaleRow}>
        <Text style={styles.chartScaleText}>
          MÁX {formatearCompacto(maximo)} {unidad}
        </Text>
        <Text style={styles.chartScaleText}>
          MÍN {formatearCompacto(minimo)} {unidad}
        </Text>
      </View>
      <View
        style={{ height: alto }}
        onLayout={(event) => setAncho(event.nativeEvent.layout.width)}
      >
        {ancho > 0 && (
          <Svg width={ancho} height={alto}>
            <Defs>
              <SvgLinearGradient
                id="historialArea"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <Stop offset="0" stopColor={noir.info} stopOpacity={0.26} />
                <Stop offset="1" stopColor={noir.info} stopOpacity={0.01} />
              </SvgLinearGradient>
            </Defs>
            {[0, 0.5, 1].map((posicion) => (
              <Line
                key={`grid-${posicion}`}
                x1={paddingX}
                y1={paddingY + posicion * (alto - paddingY * 2)}
                x2={ancho - paddingX}
                y2={paddingY + posicion * (alto - paddingY * 2)}
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth={1}
              />
            ))}
            {areaPath ? (
              <Path d={areaPath} fill="url(#historialArea)" />
            ) : null}
            {puntos.length > 1 && (
              <Path
                d={linePath}
                fill="none"
                stroke={noir.info}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {puntos.map((punto, indice) => {
              const esUltimo = indice === puntos.length - 1;
              return (
                <Circle
                  key={`punto-${punto.fecha}-${indice}`}
                  cx={x(indice)}
                  cy={y(punto.valor)}
                  r={esUltimo ? 4.5 : 2.6}
                  fill={esUltimo ? noir.mint : noir.info}
                  stroke={esUltimo ? noir.bg : 'transparent'}
                  strokeWidth={esUltimo ? 2 : 0}
                />
              );
            })}
          </Svg>
        )}
      </View>
      <View style={styles.chartDateRow}>
        <Text style={styles.chartDateText}>
          {formatearFechaCorta(puntos[0].fecha)}
        </Text>
        {puntos.length > 1 && (
          <Text style={styles.chartDateText}>
            {formatearFechaCorta(puntos[puntos.length - 1].fecha)}
          </Text>
        )}
      </View>
    </View>
  );
}

// ── Etiqueta compacta de serie ──────────────────────────────────────────────
function EtiquetaSerie({
  texto,
  icono,
  color = noir.muted,
  borde = 'rgba(255, 255, 255, 0.1)',
  fondo = 'rgba(255, 255, 255, 0.04)',
}: {
  texto: string;
  icono?: IoniconName;
  color?: string;
  borde?: string;
  fondo?: string;
}) {
  return (
    <View style={[styles.serieTag, { borderColor: borde, backgroundColor: fondo }]}>
      {icono && <Ionicons name={icono} size={9} color={color} />}
      <Text style={[styles.serieTagText, { color }]}>{texto}</Text>
    </View>
  );
}

// ── Fila de Serie ───────────────────────────────────────────────────────────
function FilaSerie({
  serie,
  esUnilateral,
  convertirPlacasKg,
  kgPorPlaca,
}: {
  serie: SerieHistorialEjercicio;
  esUnilateral: boolean;
  convertirPlacasKg: boolean;
  kgPorPlaca: number | null;
}) {
  const esNoHecha = serie.estado === 'no_hecha';

  if (serie.esCardio) {
    const partes = [
      serie.tiempoMin > 0 ? formatearTiempoCardioCompacto(serie.tiempoMin) : '',
      serie.distancia > 0 ? `${formatearNumeroCardio(serie.distancia, 2)} km` : '',
      serie.velocidad > 0 ? `${formatearNumeroCardio(serie.velocidad)} km/h` : '',
      serie.ritmo ? `${serie.ritmo}/km` : '',
      serie.nivelCardio > 0 ? `Nivel ${serie.nivelCardio}` : '',
      serie.intensidad ? formatearIntensidadCardio(serie.intensidad, true) : '',
    ].filter(Boolean);
    return (
      <View style={styles.serieRowWrap}>
        <View style={styles.serieRow}>
          <Text style={styles.serieIndex}>S{serie.setNum}</Text>
          <View style={[styles.serieValuesWrap, { flex: 1 }]}>
            <Text style={[styles.serieBrandValue, esNoHecha && styles.serieBrandMuted]}>
              {esNoHecha ? 'No realizado' : partes.join(' · ') || 'Sin medidas'}
            </Text>
          </View>
          <Ionicons name={serie.completado ? 'checkmark' : 'ellipse-outline'} size={14} color={serie.completado ? noir.mint : noir.muted} />
        </View>
        {Boolean(serie.nota) && <Text style={styles.serieNote}>{serie.nota}</Text>}
      </View>
    );
  }

  const formatoLado = (
    peso: number,
    placas: number,
    reps: number,
    carga?: SerieHistorialEjercicio['carga']
  ) => {
    if (carga?.tipo === 'placas' || placas > 0) {
      if (convertirPlacasKg && kgPorPlaca) {
        const kg = peso > 0 ? peso : placas * kgPorPlaca;
        return formatearSerie(kg, reps);
      }
      return formatearSeriePlacas(placas, reps);
    }
    return formatearSerie(peso, reps);
  };

  const detalleSecundario = (() => {
    if (serie.carga?.tipo === 'placas' || serie.placasD > 0) {
      if (convertirPlacasKg && kgPorPlaca) {
        return `${serie.placasD} ${serie.placasD === 1 ? 'placa' : 'placas'}${
          esUnilateral ? ` · I: ${serie.placasI} pl` : ''
        }`;
      }
      if (serie.pesoD > 0) {
        return `Equivale a ${formatearKg(serie.pesoD)} kg${
          esUnilateral && serie.pesoI > 0 ? ` · I: ${formatearKg(serie.pesoI)} kg` : ''
        }`;
      }
      return '';
    }
    if (
      serie.carga?.tipo === 'discos_barra' ||
      serie.carga?.tipo === 'discos_maquina'
    ) {
      const txt = formatearDetalleCarga(serie.carga);
      const txtI = serie.cargaI ? formatearDetalleCarga(serie.cargaI) : '';
      return txtI ? `${txt} · I: ${txtI}` : txt;
    }
    return '';
  })();

  return (
    <View style={styles.serieRowWrap}>
      <View style={styles.serieRow}>
        <Text
          style={[
            styles.serieIndex,
            serie.completado && styles.serieIndexDone,
          ]}
        >
          {String(serie.setNum).padStart(2, '0')}
        </Text>
        <Text style={styles.serieDot}>·</Text>

        <View style={styles.serieValuesWrap}>
          {esUnilateral ? (
            <>
              <Text
                style={[
                  styles.serieBrandValue,
                  esNoHecha && styles.serieBrandMuted,
                ]}
              >
                D: {formatoLado(serie.pesoD, serie.placasD, serie.repsD, serie.carga)}
              </Text>
              <Text style={styles.serieSeparator}>·</Text>
              <Text
                style={[
                  styles.serieBrandValue,
                  esNoHecha && styles.serieBrandMuted,
                ]}
              >
                I: {formatoLado(serie.pesoI, serie.placasI, serie.repsI, serie.cargaI)}
              </Text>
            </>
          ) : (
            <Text
              style={[
                styles.serieBrandValue,
                esNoHecha && styles.serieBrandMuted,
              ]}
            >
              {formatoLado(serie.pesoD, serie.placasD, serie.repsD, serie.carga)}
            </Text>
          )}

          {serie.rir !== null && (
            <EtiquetaSerie
              texto={`RIR ${serie.rir}`}
              color={noir.platinum}
              borde="rgba(255, 255, 255, 0.12)"
              fondo="rgba(255, 255, 255, 0.05)"
            />
          )}
          {Boolean(serie.repsMin && serie.repsMax) && (
            <EtiquetaSerie
              texto={`Obj ${serie.repsMin}${
                serie.repsMax === serie.repsMin ? '' : `–${serie.repsMax}`
              }`}
              color={noir.muted}
              borde="rgba(255, 255, 255, 0.1)"
              fondo="rgba(255, 255, 255, 0.035)"
            />
          )}
          {serie.repsParciales > 0 && (
            <EtiquetaSerie
              texto={`+${serie.repsParciales}p`}
              color={noir.champagne}
              borde="rgba(255, 209, 102, 0.28)"
              fondo="rgba(255, 209, 102, 0.09)"
            />
          )}
          {serie.esDropset && (
            <EtiquetaSerie
              texto="DROP"
              color={noir.info}
              borde="rgba(92, 200, 255, 0.28)"
              fondo="rgba(92, 200, 255, 0.09)"
            />
          )}
          {serie.estado === 'fallo' && (
            <EtiquetaSerie
              texto="FALLO"
              icono="flame"
              color={noir.champagne}
              borde="rgba(255, 209, 102, 0.3)"
              fondo="rgba(255, 209, 102, 0.1)"
            />
          )}
          {esNoHecha && (
            <EtiquetaSerie
              texto="NO HECHA"
              color={noir.muted}
              borde="rgba(255, 255, 255, 0.08)"
              fondo="rgba(255, 255, 255, 0.03)"
            />
          )}
        </View>

        <Ionicons
          name={
            esNoHecha
              ? 'remove-circle-outline'
              : serie.completado
              ? 'checkmark'
              : 'ellipse-outline'
          }
          size={14}
          color={
            esNoHecha
              ? noir.muted
              : serie.completado
              ? noir.mint
              : noir.muted2
          }
        />
      </View>

      {(detalleSecundario || serie.drops.length > 0 || Boolean(serie.nota)) && (
        <View style={styles.serieSubDetails}>
          {Boolean(detalleSecundario) && (
            <Text style={styles.serieLoadDetail}>{detalleSecundario}</Text>
          )}
          {serie.drops.length > 0 && (
            <Text style={styles.serieDrops}>
              Drops:{' '}
              {serie.drops
                .map(
                  (drop) =>
                    `${formatearSerie(drop.kg, drop.reps)}${
                      drop.rir !== null ? ` (RIR ${drop.rir})` : ''
                    }`
                )
                .join(' → ')}
            </Text>
          )}
          {Boolean(serie.nota) && (
            <Text style={styles.serieNote}>“{serie.nota}”</Text>
          )}
        </View>
      )}
    </View>
  );
}

// ── Tarjeta de Sesión en la lista ───────────────────────────────────────────
function TarjetaSesion({
  sesion,
  esUltima,
  esRecord,
  delta,
  onUsar,
  convertirPlacasKg,
  kgPorPlaca,
  onToggleConversion,
}: {
  sesion: SesionEvaluada;
  esUltima: boolean;
  esRecord: boolean;
  delta: { texto: string; tono: 'pos' | 'neg' | 'neu' } | null;
  onUsar?: (sesion: SesionHistorialEjercicio) => void;
  convertirPlacasKg: boolean;
  kgPorPlaca: number | null;
  onToggleConversion: () => void;
}) {
  const rutinaNombre = sesion.rutinaNombre?.trim() || 'Sesión libre';

  const progresoColor =
    delta?.tono === 'pos'
      ? noir.mint
      : delta?.tono === 'neg'
      ? '#FF7A90'
      : noir.muted;

  return (
    <View
      style={[
        styles.sessionCard,
        esUltima && styles.sessionCardLatest,
        !esUltima && esRecord && styles.sessionCardRecord,
      ]}
    >
      {/* Cabecera de la sesión */}
      <View style={styles.sessionHeader}>
        <View style={styles.sessionDateBox}>
          <Text style={styles.sessionDateTitle}>
            {formatearFecha(sesion.fecha)}
          </Text>
          <Text style={styles.sessionRelativeText}>
            {textoDiasRelativo(sesion.fecha)}
          </Text>
        </View>

        <View style={styles.sessionBadgesRow}>
          <View style={styles.routineBadge}>
            <Ionicons name="barbell-outline" size={10} color={noir.platinum} />
            <Text style={styles.routineBadgeText} numberOfLines={1}>
              {rutinaNombre}
            </Text>
          </View>

          {!sesion.esCardio && sesion.esUnilateral && (
            <View
              style={[
                styles.badgePill,
                {
                  backgroundColor: 'rgba(92, 200, 255, 0.1)',
                  borderColor: 'rgba(92, 200, 255, 0.28)',
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: noir.info }]}>D/I</Text>
            </View>
          )}

          {esUltima && (
            <View style={[styles.badgePill, styles.badgeLatest]}>
              <Text style={[styles.badgeText, { color: noir.mint }]}>
                ÚLTIMA
              </Text>
            </View>
          )}

          {esRecord && (
            <View style={[styles.badgePill, styles.badgeRecord]}>
              <Ionicons name="trophy" size={9} color={noir.champagne} />
              <Text style={[styles.badgeText, { color: noir.champagne }]}>
                PR
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* KPIs inline limpios: Mejor serie · Progreso (sin volumen total de entrenamiento) */}
      <View style={styles.sessionKpisStrip}>
        <View style={[styles.sessionKpiCol, !sesion.esCardio && { flex: 1 }]}>
          <Text style={styles.sessionKpiLabel}>{sesion.esCardio ? 'Tiempo' : 'Mejor serie'}</Text>
          <Text style={styles.sessionKpiValue} numberOfLines={1}>
            {sesion.esCardio ? formatearTiempoCardioCompacto(sesion.tiempoTotalMin) : mejorMarcaTexto(sesion)}
          </Text>
        </View>

        {sesion.esCardio && (
          <View style={styles.sessionKpiCol}>
            <Text style={styles.sessionKpiLabel}>Intensidad media</Text>
            <Text style={styles.sessionKpiValue} numberOfLines={1}>
              {sesion.intensidadMedia > 0 ? `RPE ${formatearNumeroCardio(sesion.intensidadMedia)}/10` : '—'}
            </Text>
          </View>
        )}

        {delta && (
          <View style={styles.sessionKpiColWide}>
            <Text style={styles.sessionKpiLabel}>Progreso</Text>
            <Text
              style={[styles.sessionKpiProgress, { color: progresoColor }]}
              numberOfLines={2}
            >
              {delta.texto}
            </Text>
          </View>
        )}
      </View>

      {/* Desglose de series */}
      <View style={styles.seriesSection}>
        <View style={styles.seriesContainerHeader}>
          <Text style={styles.seriesContainerTitle}>{sesion.esCardio ? 'SPLITS REALIZADOS' : 'SERIES REALIZADAS'}</Text>
          <View style={styles.seriesHeaderRight}>
            {!sesion.esCardio && sesion.usaPlacas && kgPorPlaca && (
              <Pressable
                onPress={onToggleConversion}
                hitSlop={6}
                style={styles.seriesToggleLink}
              >
                <Text style={styles.seriesToggleText}>
                  {convertirPlacasKg ? 'Ver placas' : 'En kg'}
                </Text>
              </Pressable>
            )}
            <Text style={styles.seriesContainerCount}>
            {sesion.seriesCompletadas}/{sesion.series.length} {sesion.esCardio ? 'completados' : 'completadas'}
            </Text>
          </View>
        </View>

        {sesion.series.map((serie) => (
          <FilaSerie
            key={`${sesion.id}-serie-${serie.setNum}`}
            serie={serie}
            esUnilateral={sesion.esUnilateral}
            convertirPlacasKg={convertirPlacasKg}
            kgPorPlaca={kgPorPlaca}
          />
        ))}
      </View>

      {/* Notas de la sesión o del ejercicio */}
      {Boolean(sesion.notaSesion) && (
        <View
          style={[
            styles.exerciseNote,
            {
              backgroundColor: 'rgba(92, 200, 255, 0.04)',
              borderColor: 'rgba(92, 200, 255, 0.14)',
            },
          ]}
        >
          <Ionicons name="document-text-outline" size={12} color={noir.info} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.exerciseNoteLabel, { color: noir.info }]}>
              NOTA DE SESIÓN
            </Text>
            <Text style={styles.exerciseNoteText} numberOfLines={3}>
              {sesion.notaSesion}
            </Text>
          </View>
        </View>
      )}

      {Boolean(sesion.notaEjercicio) && (
        <View style={styles.exerciseNote}>
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={12}
            color={noir.champagne}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.exerciseNoteLabel}>NOTA DEL EJERCICIO</Text>
            <Text style={styles.exerciseNoteText}>{sesion.notaEjercicio}</Text>
          </View>
        </View>
      )}

      {/* Botón para aplicar series */}
      {onUsar && (
        <Pressable
          onPress={() => onUsar(sesion)}
          style={({ pressed }) => [
            styles.useButtonWrap,
            esUltima && styles.useButtonLatestShadow,
            pressed && { opacity: 0.78, transform: [{ scale: 0.994 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Usar series del ${formatearFecha(sesion.fecha)}`}
        >
          {esUltima ? (
            <LinearGradient
              colors={['rgba(24, 90, 82, 0.56)', 'rgba(13, 47, 52, 0.8)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.useButtonLatest}
            >
              <Ionicons name="repeat" size={15} color={noir.mint} />
              <Text style={styles.useButtonLatestText}>
                {sesion.esCardio ? 'Repetir estos splits' : 'Repetir estas series'}
              </Text>
              <Ionicons name="arrow-forward" size={14} color={noir.mint} />
            </LinearGradient>
          ) : (
            <View style={styles.useButtonSecondary}>
              <Ionicons name="document-text-outline" size={15} color={noir.info} />
              <Text style={styles.useButtonSecondaryText}>
                {sesion.esCardio ? 'Cargar estos splits hoy' : 'Cargar estas series hoy'}
              </Text>
              <Ionicons name="arrow-forward" size={14} color={noir.info} />
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

const METRICAS_CARDIO = [
  { id: 'tiempoCardio', etiqueta: 'Tiempo', titulo: 'Duración por sesión', unidad: 'min' },
  { id: 'cargaCardio', etiqueta: 'Carga', titulo: 'Carga de entrenamiento', unidad: 'min × zona' },
  { id: 'intensidadCardio', etiqueta: 'Intensidad', titulo: 'Intensidad media', unidad: 'RPE' },
  { id: 'distanciaCardio', etiqueta: 'Distancia', titulo: 'Distancia total', unidad: 'km' },
  { id: 'velocidadCardio', etiqueta: 'Velocidad', titulo: 'Velocidad media', unidad: 'km/h' },
] as const;
type MetricaCardioGrafica = typeof METRICAS_CARDIO[number]['id'];

function PanelPreviaCardio({
  sesiones, onUsar,
}: { sesiones: SesionEvaluada[]; onUsar?: (sesion: SesionHistorialEjercicio) => void }) {
  const [seleccion, setSeleccion] = useState<MetricaCardioGrafica>('cargaCardio');
  const [mostrar, setMostrar] = useState(true);
  const metricas = METRICAS_CARDIO.filter((m) => sesiones.some((s) => valorMetrica(s, m.id) > 0));
  const activa = metricas.find((m) => m.id === seleccion) || metricas[0] || METRICAS_CARDIO[0];
  const comparables = sesiones.filter((s) => valorMetrica(s, activa.id) > 0);
  const primera = comparables[comparables.length - 1];
  const ultima = comparables[0];
  const delta = primera && ultima && comparables.length > 1
    ? (valorMetrica(ultima, activa.id) / valorMetrica(primera, activa.id) - 1) * 100
    : null;
  const mejorTiempo = Math.max(0, ...sesiones.map((s) => s.tiempoTotalMin));
  const intensidad = sesiones.find((s) => s.intensidadMedia > 0)?.intensidadMedia || 0;
  const metricaSeguimiento = sesiones.some((s) => s.cargaCardio > 0) ? 'cargaCardio' : 'tiempoCardio';
  const record = sesiones.reduce<SesionEvaluada | null>((mejor, s) =>
    !mejor || s.tiempoTotalMin > mejor.tiempoTotalMin ? s : mejor, null);

  return (
    <>
      <View style={styles.heroSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionKickerTitle}>PROGRESO CARDIO</Text>
          <Pressable onPress={() => setMostrar((v) => !v)} style={styles.chartToggleBtn} accessibilityRole="button">
            <Ionicons name="analytics-outline" size={13} color={noir.info} />
            <Text style={styles.chartToggleText}>{mostrar ? 'Ocultar' : 'Curva'}</Text>
          </Pressable>
        </View>
        <View style={styles.threeCardsRow}>
          {[
            { titulo: 'Mejor tiempo', valor: formatearTiempoCardioCompacto(mejorTiempo), sub: 'Duración máxima' },
            { titulo: 'Intensidad', valor: intensidad > 0 ? `RPE ${formatearNumeroCardio(intensidad)}/10` : '—', sub: 'Última media' },
            { titulo: 'Variación', valor: delta === null ? '—' : `${delta > 0 ? '+' : ''}${formatearNumero(delta)}%`, sub: `${activa.etiqueta} vs. primera` },
          ].map((m) => (
            <View key={m.titulo} style={styles.miniStatCard}>
              <Text style={styles.miniStatLabel}>{m.titulo}</Text>
              <Text style={[styles.miniStatValue, { color: noir.info }]} adjustsFontSizeToFit numberOfLines={1}>{m.valor}</Text>
              <Text style={styles.miniStatSub}>{m.sub}</Text>
            </View>
          ))}
        </View>
        {mostrar && (
          <View style={styles.chartCard}>
            <View style={styles.chartTitleBlock}>
              <Text style={styles.chartKicker}>CURVA DE PROGRESO</Text>
              <Text style={styles.chartTitle}>{activa.titulo}</Text>
            </View>
            <View style={styles.metricTabs}>
              {metricas.map((m) => (
                <Pressable key={m.id} onPress={() => { vibrarBoton(4); setSeleccion(m.id); }}
                  style={[styles.metricTab, activa.id === m.id && styles.metricTabActive]}>
                  <Text style={[styles.metricTabText, activa.id === m.id && styles.metricTabTextActive]}>{m.etiqueta}</Text>
                </Pressable>
              ))}
            </View>
            <GraficoEvolucion sesiones={[...sesiones].reverse()} metrica={activa.id} unidad={activa.unidad} />
            <Text style={styles.chartFooterText}>
              {activa.id === 'cargaCardio'
                ? 'Carga estimada por duración e intensidad. Un aumento indica más carga, no necesariamente mejor condición.'
                : activa.id === 'intensidadCardio'
                ? 'La intensidad describe el esfuerzo percibido de cada sesión.'
                : 'Compara sesiones de la misma actividad y condiciones similares.'}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionKickerTitle}>SESIONES CARDIO ({sesiones.length})</Text>
      </View>
      {sesiones.map((sesion, i) => {
        const anterior = sesiones[i + 1];
        const actual = valorMetrica(sesion, metricaSeguimiento);
        const previo = anterior ? valorMetrica(anterior, metricaSeguimiento) : 0;
        const cambio = previo > 0 && actual > 0 ? (actual / previo - 1) * 100 : null;
        return (
          <TarjetaSesion key={sesion.id} sesion={sesion} esUltima={i === 0}
            esRecord={Boolean(record && record.id === sesion.id && mejorTiempo > 0)}
            delta={cambio === null ? null : {
              texto: `${cambio > 0 ? '+' : ''}${formatearNumero(cambio)}% · ${metricaSeguimiento === 'cargaCardio' ? 'carga' : 'tiempo'}`,
              tono: 'neu',
            }}
            convertirPlacasKg={false} kgPorPlaca={null} onToggleConversion={() => undefined} onUsar={onUsar} />
        );
      })}
    </>
  );
}

// ── COMPONENTE PRINCIPAL MODAL ──────────────────────────────────────────────
export default function HistorialEjercicioModal({
  visible,
  nombreEjercicio,
  esCardio,
  registroActualId,
  onClose,
  onUsarSesion,
}: Props) {
  const { topInset, barBottomPadding, gutter, contentMaxWidth } = useLayout();
  const [estadoFetch, setEstadoFetch] = useState<{
    clave: string;
    sesiones: SesionHistorialEjercicio[];
    error: string | null;
  } | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [metrica, setMetrica] = useState<MetricaGrafica>('e1rm');
  const [mostrarGrafica, setMostrarGrafica] = useState(false);
  const [filtroUnidad, setFiltroUnidad] = useState<FiltroUnidad>('todas');
  const [kgPorPlaca, setKgPorPlaca] = useState<number | null>(null);
  const [convertirPlacasKg, setConvertirPlacasKg] = useState(false);

  const claveActual = `${nombreEjercicio.trim()}|${registroActualId ?? ''}|${recarga}`;
  const cargando =
    visible &&
    Boolean(nombreEjercicio.trim()) &&
    estadoFetch?.clave !== claveActual;
  const sesiones = useMemo(
    () => (estadoFetch?.clave === claveActual ? estadoFetch.sesiones : []),
    [estadoFetch, claveActual]
  );
  const error =
    estadoFetch?.clave === claveActual ? estadoFetch.error : null;

  useEffect(() => {
    let activo = true;
    leerPreferenciasCarga()
      .then((preferencias) => {
        const equivalencia =
          preferencias[normalizarNombreParaPreferencia(nombreEjercicio)]
            ?.kgPorPlaca || null;
        if (activo) {
          setKgPorPlaca(equivalencia);
          setConvertirPlacasKg(false);
          setFiltroUnidad('todas');
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [nombreEjercicio]);

  useEffect(() => {
    if (!visible || !nombreEjercicio.trim()) return;
    let cancelado = false;
    const cargar = async () => {
      try {
        const historial = await obtenerHistorialEjercicio(
          nombreEjercicio,
          registroActualId
        );
        if (!cancelado) {
          setEstadoFetch({ clave: claveActual, sesiones: historial, error: null });
        }
      } catch (err: unknown) {
        if (cancelado) return;
        setEstadoFetch({
          clave: claveActual,
          sesiones: [],
          error:
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el historial del ejercicio.',
        });
      }
    };
    void cargar();
    return () => {
      cancelado = true;
    };
  }, [visible, nombreEjercicio, registroActualId, claveActual]);

  const sesionesEvaluadasDesc = useMemo(
    () =>
      [...sesiones]
        .sort((a, b) => {
          const porFecha = b.fecha.localeCompare(a.fecha);
          return porFecha !== 0 ? porFecha : b.creadoEn.localeCompare(a.creadoEn);
        })
        .map((sesion) => evaluarSesion(sesion, convertirPlacasKg, kgPorPlaca)),
    [sesiones, convertirPlacasKg, kgPorPlaca]
  );

  const disponibilidadUnidades = useMemo(() => {
    const tieneKg = sesionesEvaluadasDesc.some((s) => s.unidadEfectiva === 'kg');
    const tienePlacas = sesionesEvaluadasDesc.some(
      (s) => s.unidadEfectiva === 'placas'
    );
    const algunaConPlacas = sesiones.some((s) => s.usaPlacas && s.mejorPlacas > 0);
    return {
      tieneKg,
      tienePlacas,
      mixto: tieneKg && tienePlacas,
      puedeConvertirPlacasKg: Boolean(algunaConPlacas && kgPorPlaca && kgPorPlaca > 0),
    };
  }, [sesiones, sesionesEvaluadasDesc, kgPorPlaca]);

  const sesionesFiltradasDesc = useMemo(() => {
    if (filtroUnidad === 'todas' || !disponibilidadUnidades.mixto) {
      return sesionesEvaluadasDesc;
    }
    const filtradas = sesionesEvaluadasDesc.filter(
      (s) => s.unidadEfectiva === filtroUnidad
    );
    return filtradas.length > 0 ? filtradas : sesionesEvaluadasDesc;
  }, [sesionesEvaluadasDesc, filtroUnidad, disponibilidadUnidades.mixto]);

  const sesionesFiltradasAsc = useMemo(
    () => [...sesionesFiltradasDesc].reverse(),
    [sesionesFiltradasDesc]
  );

  const rutinasUnicas = useMemo(() => {
    const conjunto = new Set<string>();
    sesionesFiltradasDesc.forEach((s) => {
      const r = s.rutinaNombre?.trim();
      if (r) conjunto.add(r);
    });
    return Array.from(conjunto);
  }, [sesionesFiltradasDesc]);

  // Unidad principal para las 3 tarjetas superiores y la gráfica
  const unidadActiva: UnidadSesion = useMemo(() => {
    if (filtroUnidad === 'placas' && disponibilidadUnidades.tienePlacas) {
      return 'placas';
    }
    if (filtroUnidad === 'kg' && disponibilidadUnidades.tieneKg) {
      return 'kg';
    }
    const ultimaConCarga = sesionesFiltradasDesc.find(
      (s) => s.unidadEfectiva === 'placas' || s.unidadEfectiva === 'kg'
    );
    if (ultimaConCarga) return ultimaConCarga.unidadEfectiva;
    return 'reps';
  }, [filtroUnidad, disponibilidadUnidades, sesionesFiltradasDesc]);

  const resumen = useMemo(() => {
    const sesionesUnidad =
      unidadActiva === 'reps'
        ? sesionesFiltradasAsc
        : sesionesFiltradasAsc.filter((s) => s.unidadEfectiva === unidadActiva);

    const mejorPeso = sesionesUnidad.reduce(
      (max, s) => Math.max(max, s.pesoEfectivo),
      0
    );
    const mejorE1RM = sesionesUnidad.reduce(
      (max, s) => Math.max(max, s.e1RMEfectivo),
      0
    );
    const mejorPlacas = sesionesUnidad.reduce(
      (max, s) => Math.max(max, s.placasEfectivas),
      0
    );
    const mejorE1RMPlacas = sesionesUnidad.reduce(
      (max, s) => Math.max(max, s.e1RMPlacasEfectivo),
      0
    );
    const mejorReps = sesionesUnidad.reduce(
      (max, s) => Math.max(max, s.mejorReps),
      0
    );

    const volumenMedioKg =
      sesionesUnidad.length > 0
        ? sesionesUnidad.reduce((t, s) => t + s.volumenKgEfectivo, 0) /
          sesionesUnidad.length
        : 0;
    const volumenMedioPlacas =
      sesionesUnidad.length > 0
        ? sesionesUnidad.reduce((t, s) => t + s.volumenPlacasEfectivo, 0) /
          sesionesUnidad.length
        : 0;
    const totalRepsMedio =
      sesionesUnidad.length > 0
        ? sesionesUnidad.reduce((t, s) => t + s.totalReps, 0) /
          sesionesUnidad.length
        : 0;

    const sesionesConMarca = sesionesUnidad.filter(
      (s) => valorProgresoComparable(s, unidadActiva) > 0
    );
    const primeraMarca = sesionesConMarca[0] || null;
    const ultimaMarca = sesionesConMarca[sesionesConMarca.length - 1] || null;

    const deltaPct =
      sesionesConMarca.length >= 2 && primeraMarca && ultimaMarca
        ? ((valorProgresoComparable(ultimaMarca, unidadActiva) -
            valorProgresoComparable(primeraMarca, unidadActiva)) /
            valorProgresoComparable(primeraMarca, unidadActiva)) *
          100
        : null;

    const sesionRecord = sesionesUnidad.reduce<SesionEvaluada | null>(
      (max, s) => {
        if (!max) return s;
        const valS = valorProgresoComparable(s, unidadActiva);
        const valMax = valorProgresoComparable(max, unidadActiva);
        if (valS > valMax) return s;
        if (valS === valMax) {
          if (unidadActiva === 'placas' && s.placasEfectivas > max.placasEfectivas) {
            return s;
          }
          if (unidadActiva === 'kg' && s.pesoEfectivo > max.pesoEfectivo) {
            return s;
          }
        }
        return max;
      },
      sesionesUnidad[0] || null
    );

    return {
      sesionesUnidad,
      mejorPeso,
      mejorE1RM,
      mejorPlacas,
      mejorE1RMPlacas,
      mejorReps,
      volumenMedioKg,
      volumenMedioPlacas,
      totalRepsMedio,
      deltaPct,
      sesionRecord,
    };
  }, [sesionesFiltradasAsc, unidadActiva]);

  const metricasDisponibles = useMemo(() => {
    if (unidadActiva === 'placas') {
      return [
        { id: 'e1rmPlacas' as const, etiqueta: '1RM', titulo: '1RM estimado (placas)', unidad: 'pl' },
        { id: 'placas' as const, etiqueta: 'Placas', titulo: 'Placas máximas', unidad: 'pl' },
        { id: 'reps' as const, etiqueta: 'Reps', titulo: 'Repeticiones máximas', unidad: 'reps' },
      ];
    }
    if (unidadActiva === 'kg') {
      return [
        { id: 'e1rm' as const, etiqueta: '1RM', titulo: '1RM estimado', unidad: 'kg' },
        { id: 'peso' as const, etiqueta: 'Peso', titulo: 'Peso máximo', unidad: 'kg' },
        { id: 'reps' as const, etiqueta: 'Reps', titulo: 'Repeticiones máximas', unidad: 'reps' },
      ];
    }
    return [
      { id: 'reps' as const, etiqueta: 'Reps', titulo: 'Repeticiones máximas', unidad: 'reps' },
    ];
  }, [unidadActiva]);

  const metricaActiva =
    metricasDisponibles.find((item) => item.id === metrica) ||
    metricasDisponibles[0];

  const deltaPct = resumen.deltaPct;
  const recordPrincipal = useMemo(() => {
    const rec = resumen.sesionRecord;
    if (!rec) return { principal: '—', complemento: '' };
    if (unidadActiva === 'placas') {
      return {
        principal: `${rec.placasEfectivas} pl`,
        complemento: rec.repsPlacasEfectivo > 0 ? `× ${rec.repsPlacasEfectivo}` : '',
      };
    }
    if (unidadActiva === 'kg') {
      return {
        principal: `${formatearKg(rec.pesoEfectivo)} kg`,
        complemento: rec.repsPesoEfectivo > 0 ? `× ${rec.repsPesoEfectivo}` : '',
      };
    }
    return {
      principal: `${rec.mejorReps}`,
      complemento: 'reps',
    };
  }, [resumen.sesionRecord, unidadActiva]);

  const subtituloRutinas = useMemo(() => {
    if (rutinasUnicas.length === 0) return 'Sesiones libres';
    if (rutinasUnicas.length === 1) return `En rutina ${rutinasUnicas[0]}`;
    return `En ${rutinasUnicas.slice(0, 2).join(', ')}${
      rutinasUnicas.length > 2 ? ` +${rutinasUnicas.length - 2}` : ''
    }`;
  }, [rutinasUnicas]);

  const cerrar = () => {
    vibrarBoton(8);
    onClose();
  };

  const usarSesion = (sesion: SesionHistorialEjercicio) => {
    vibrarBoton(14);
    onUsarSesion?.(sesion);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={cerrar}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <LinearGradient
          colors={['#0A0D14', noir.bg, '#050609']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Cabecera Superior */}
        <View
          style={[
            styles.header,
            {
              paddingTop: Math.max(topInset, 12),
              paddingHorizontal: gutter,
            },
          ]}
        >
          <View
            style={[
              styles.headerInner,
              { maxWidth: contentMaxWidth, width: '100%' },
            ]}
          >
            <View style={styles.headerCopy}>
              <View style={styles.headerKickerRow}>
                <Text style={styles.headerKicker}>PREVIA DEL EJERCICIO</Text>
                {sesionesEvaluadasDesc.length > 0 && (
                  <>
                    <View style={styles.headerKickerDot} />
                    <Text style={styles.headerKickerBadge}>
                      {sesionesEvaluadasDesc.length}{' '}
                      {sesionesEvaluadasDesc.length === 1 ? 'sesión' : 'sesiones'}
                    </Text>
                  </>
                )}
              </View>
              <Text style={styles.headerTitle} numberOfLines={2}>
                {nombreEjercicio}
              </Text>
            </View>

            <Pressable
              onPress={cerrar}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && { opacity: 0.7 },
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cerrar previa de ejercicio"
            >
              <Ionicons name="close" size={19} color={noir.text} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: gutter,
              paddingBottom: Math.max(barBottomPadding, 18) + 34,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.content,
              { maxWidth: contentMaxWidth, width: '100%' },
            ]}
          >
            {cargando ? (
              <View style={styles.loadingCard}>
                <View style={styles.loadingOrb}>
                  <ActivityIndicator color={noir.info} size="small" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.loadingTitle}>Cargando evolución</Text>
                  <Text style={styles.loadingText}>
                    Consultando registros previos…
                  </Text>
                </View>
              </View>
            ) : error ? (
              <View style={styles.emptyCard}>
                <View style={[styles.emptyIcon, styles.errorIcon]}>
                  <Ionicons
                    name="cloud-offline-outline"
                    size={24}
                    color="#FF7A90"
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  No pudimos cargar el historial
                </Text>
                <Text style={styles.emptyText}>
                  Revisa tu conexión e inténtalo de nuevo.
                </Text>
                <Text style={styles.errorDetail} numberOfLines={3}>
                  {error}
                </Text>
                <Pressable
                  onPress={() => {
                    setEstadoFetch(null);
                    setRecarga((valor) => valor + 1);
                  }}
                  style={({ pressed }) => [
                    styles.retryButton,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Ionicons name="refresh" size={13} color={noir.info} />
                  <Text style={styles.retryButtonText}>Reintentar</Text>
                </Pressable>
              </View>
            ) : sesionesEvaluadasDesc.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name={esCardio || esNombreCardio(nombreEjercicio) ? 'pulse-outline' : 'barbell-outline'}
                    size={25}
                    color={noir.info}
                  />
                </View>
                <Text style={styles.emptyTitle}>Aún no hay registros</Text>
                <Text style={styles.emptyText}>
                  Cuando completes una sesión con{' '}
                  <Text style={styles.emptyStrong}>{nombreEjercicio}</Text>,
                  {esCardio || esNombreCardio(nombreEjercicio)
                    ? 'aquí verás tu duración, intensidad y evolución por splits.'
                    : 'aquí verás tu récord en kilos o placas, las repeticiones y la curva de progreso.'}
                </Text>
                <View style={styles.emptyHint}>
                  <Ionicons
                    name="information-circle-outline"
                    size={12}
                    color={noir.muted}
                  />
                  <Text style={styles.emptyHintText}>
                    Aparecerá automáticamente al finalizar tu entrenamiento.
                  </Text>
                </View>
              </View>
            ) : esCardio || sesionesEvaluadasDesc.some((s) => s.esCardio) || esNombreCardio(nombreEjercicio) ? (
              <PanelPreviaCardio
                key={nombreEjercicio}
                sesiones={sesionesEvaluadasDesc.filter((s) => s.esCardio)}
                onUsar={onUsarSesion ? usarSesion : undefined}
              />
            ) : (
              <>
                {/* ── SECCIÓN 1: PROGRESO Y MEDIDAS (3 tarjetas compactas) ── */}
                <View style={styles.heroSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionKickerTitle}>
                      PROGRESO Y MEDIDAS
                    </Text>

                    <View style={styles.sectionControlsRow}>
                      {disponibilidadUnidades.puedeConvertirPlacasKg ? (
                        <View style={styles.unitSegmented}>
                          <Pressable
                            onPress={() => {
                              vibrarBoton(4);
                              setConvertirPlacasKg(false);
                            }}
                            style={[
                              styles.unitSegmentBtn,
                              !convertirPlacasKg && styles.unitSegmentBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.unitSegmentText,
                                !convertirPlacasKg && styles.unitSegmentTextActive,
                              ]}
                            >
                              Placas
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              vibrarBoton(4);
                              setConvertirPlacasKg(true);
                            }}
                            style={[
                              styles.unitSegmentBtn,
                              convertirPlacasKg && styles.unitSegmentBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.unitSegmentText,
                                convertirPlacasKg && styles.unitSegmentTextActive,
                              ]}
                            >
                              En kg
                            </Text>
                          </Pressable>
                        </View>
                      ) : disponibilidadUnidades.mixto ? (
                        <View style={styles.unitSegmented}>
                          {(
                            [
                              { id: 'todas', label: 'Todas' },
                              { id: 'placas', label: 'Placas' },
                              { id: 'kg', label: 'Kilos' },
                            ] as const
                          ).map((item) => {
                            const activo = filtroUnidad === item.id;
                            return (
                              <Pressable
                                key={item.id}
                                onPress={() => {
                                  vibrarBoton(4);
                                  setFiltroUnidad(item.id);
                                }}
                                style={[
                                  styles.unitSegmentBtn,
                                  activo && styles.unitSegmentBtnActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.unitSegmentText,
                                    activo && styles.unitSegmentTextActive,
                                  ]}
                                >
                                  {item.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}

                      <Pressable
                        onPress={() => {
                          vibrarBoton(4);
                          setMostrarGrafica((v) => !v);
                        }}
                        style={[
                          styles.chartToggleBtn,
                          mostrarGrafica && styles.chartToggleBtnActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={
                          mostrarGrafica
                            ? 'Ocultar gráfica de progreso'
                            : 'Ver gráfica de progreso'
                        }
                      >
                        <Ionicons
                          name="analytics-outline"
                          size={12}
                          color={mostrarGrafica ? noir.info : noir.platinum}
                        />
                        <Text
                          style={[
                            styles.chartToggleText,
                            mostrarGrafica && styles.chartToggleTextActive,
                          ]}
                        >
                          {mostrarGrafica ? 'Ocultar' : 'Curva'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.threeCardsRow}>
                    {/* Card 1: Sesiones */}
                    <View style={styles.miniStatCard}>
                      <View style={styles.miniStatTop}>
                        <Text style={styles.miniStatLabel} numberOfLines={1}>
                          Sesiones
                        </Text>
                        <Ionicons
                          name="calendar-outline"
                          size={14}
                          color={noir.mint}
                        />
                      </View>
                      <Text
                        style={[styles.miniStatValue, { color: noir.info }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {sesionesFiltradasDesc.length}
                      </Text>
                      <Text style={styles.miniStatSub} numberOfLines={2}>
                        {subtituloRutinas}
                      </Text>
                    </View>

                    {/* Card 2: Mejor Registro */}
                    <View style={styles.miniStatCard}>
                      <View style={styles.miniStatTop}>
                        <Text style={styles.miniStatLabel} numberOfLines={1}>
                          Mejor Registro
                        </Text>
                        <Ionicons
                          name="trophy-outline"
                          size={14}
                          color={noir.champagne}
                        />
                      </View>
                      <Text
                        style={[styles.miniStatValue, { color: noir.champagne }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.68}
                      >
                        {recordPrincipal.principal}
                        {recordPrincipal.complemento ? (
                          <Text style={styles.miniStatUnitInline}>
                            {' '}
                            {recordPrincipal.complemento}
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={styles.miniStatSub} numberOfLines={2}>
                        {resumen.sesionRecord
                          ? `${textoDiasRelativo(resumen.sesionRecord.fecha)}${
                              resumen.sesionRecord.rutinaNombre
                                ? ` · ${resumen.sesionRecord.rutinaNombre}`
                                : ''
                            }`
                          : 'Sin marcas'}
                      </Text>
                    </View>

                    {/* Card 3: Progreso */}
                    <View style={styles.miniStatCard}>
                      <View style={styles.miniStatTop}>
                        <Text style={styles.miniStatLabel} numberOfLines={1}>
                          Progreso
                        </Text>
                        <Ionicons
                          name={
                            deltaPct === null || Math.abs(deltaPct) < 0.05
                              ? 'remove-outline'
                              : deltaPct > 0
                              ? 'trending-up'
                              : 'trending-down'
                          }
                          size={14}
                          color={
                            deltaPct === null || Math.abs(deltaPct) < 0.05
                              ? noir.muted
                              : deltaPct > 0
                              ? noir.mint
                              : '#FF7A90'
                          }
                        />
                      </View>
                      <Text
                        style={[
                          styles.miniStatValue,
                          {
                            color:
                              deltaPct === null || Math.abs(deltaPct) < 0.05
                                ? noir.muted
                                : deltaPct > 0
                                ? noir.mint
                                : '#FF7A90',
                          },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.72}
                      >
                        {deltaPct === null
                          ? '—'
                          : `${deltaPct > 0 ? '+' : ''}${formatearNumero(deltaPct, 1)}%`}
                      </Text>
                      <Text style={styles.miniStatSub} numberOfLines={2}>
                        {deltaPct === null
                          ? 'Primera sesión'
                          : unidadActiva === 'placas'
                          ? 'en placas · vs. 1ª'
                          : unidadActiva === 'kg'
                          ? 'en kg · vs. 1ª'
                          : 'vs. primera marca'}
                      </Text>
                    </View>
                  </View>

                  {/* Curva desplegable bajo demanda */}
                  {mostrarGrafica && (
                    <View style={styles.chartCard}>
                      <View style={styles.chartHeader}>
                        <View style={styles.chartTitleBlock}>
                          <Text style={styles.chartKicker}>CURVA DE PROGRESO</Text>
                          <Text style={styles.chartTitle}>
                            {metricaActiva.titulo}
                          </Text>
                        </View>

                        <View style={styles.metricTabs}>
                          {metricasDisponibles.map((item) => {
                            const activa = item.id === metricaActiva.id;
                            return (
                              <Pressable
                                key={item.id}
                                onPress={() => {
                                  vibrarBoton(4);
                                  setMetrica(item.id);
                                }}
                                style={[
                                  styles.metricTab,
                                  activa && styles.metricTabActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.metricTabText,
                                    activa && styles.metricTabTextActive,
                                  ]}
                                >
                                  {item.etiqueta}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      <GraficoEvolucion
                        sesiones={resumen.sesionesUnidad}
                        metrica={metricaActiva.id}
                        unidad={metricaActiva.unidad}
                      />

                      <View style={styles.chartFooter}>
                        <Text style={styles.chartFooterText}>
                          {resumen.sesionesUnidad.length}{' '}
                          {resumen.sesionesUnidad.length === 1
                            ? 'sesión comparada'
                            : 'sesiones comparadas'}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* ── SECCIÓN 2: TODAS LAS SESIONES ── */}
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionKickerTitle}>
                    TODAS LAS SESIONES ({sesionesFiltradasDesc.length})
                  </Text>
                </View>

                {sesionesFiltradasDesc.map((sesion, indice) => {
                  const anterior = sesionesFiltradasDesc[indice + 1] || null;
                  const delta = calcularDeltaEntreSesiones(sesion, anterior);
                  const esRecord =
                    resumen.sesionRecord !== null &&
                    sesion.id === resumen.sesionRecord.id &&
                    valorProgresoComparable(sesion, unidadActiva) > 0;

                  return (
                    <TarjetaSesion
                      key={sesion.id}
                      sesion={sesion}
                      esUltima={indice === 0}
                      esRecord={esRecord}
                      delta={delta}
                      kgPorPlaca={kgPorPlaca}
                      convertirPlacasKg={convertirPlacasKg}
                      onToggleConversion={() =>
                        setConvertirPlacasKg((value) => !value)
                      }
                      onUsar={onUsarSesion ? usarSesion : undefined}
                    />
                  );
                })}

                <View style={styles.footerNote}>
                  <Ionicons
                    name="time-outline"
                    size={13}
                    color={noir.muted2}
                  />
                  <Text style={styles.footerNoteText}>
                    Historial cronológico ordenado por fecha de entrenamiento.
                  </Text>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
