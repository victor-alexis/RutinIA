import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from 'react-native-svg';
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { differenceInCalendarDays, format, isValid, parseISO, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { DIAS_SEMANA_ABREV, DIAS_SEMANA_NOMBRES, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import type { DatosActividad, EntrenamientoCompletado } from '../../servicios/resumenActividad';
import {
  obtenerHistorialEjercicio,
  registrosDeRango,
  type SesionHistorialEjercicio,
} from '../../servicios/registros';
import { aplicarPlanASemana } from '../../servicios/planes';
import type { EjercicioRegistro, Registro, Rutina } from '../../tipos';
import { calcularActividad, type VistaActividad } from '../../utilidades/actividad';
import { aISO } from '../../utilidades/fechas';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { ordenarPorOrdenSesion } from '../../utilidades/reordenar';
import {
  formatearPreviaSplitCardio,
  formatearTiempoCardioCompacto,
  parsearTiempoAMinutos,
} from '../../utilidades/cardio';
import { parsearNotasSesion } from '../../utilidades/notasSesion';
import { vibrarBoton } from '../../utilidades/hapticos';
import { emitirCambioDatos } from '../../utilidades/sincronizacion';
import type { SesionActivaInfo } from '../../utilidades/sesionActiva';
import { styles } from './DetalleActividadModal.estilos';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const TITULO_VISTA: Record<VistaActividad['tipo'], string> = {
  semana: 'Actividad semanal',
  pendientes: 'Días por entrenar',
  historial: 'Historial de entrenamientos',
  plan: 'Plan activo',
  dia: 'Actividad del día',
};

function normalizarClave(texto?: string | null): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizar(texto: string): string {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : '';
}

function fechaVisible(fecha: string): string {
  const d = parseISO(fecha);
  return isValid(d) ? capitalizar(format(d, "EEEE d 'de' MMMM", { locale: es })) : fecha;
}

function fechaCortaVisible(fecha: string): string {
  const d = parseISO(fecha);
  return isValid(d) ? capitalizar(format(d, 'EEE d MMM', { locale: es })) : fecha;
}

function etiquetaRelativa(fechaISO: string, referenciaISO: string): string {
  const f = parseISO(fechaISO);
  const r = parseISO(referenciaISO);
  if (!isValid(f) || !isValid(r)) return '';
  const diff = differenceInCalendarDays(r, f);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  if (diff === -1) return 'Mañana';
  if (diff > 1 && diff <= 14) return `Hace ${diff} d`;
  if (diff < -1 && diff >= -7) return `En ${Math.abs(diff)} d`;
  return '';
}

function formatearDuracion(segundos?: number, compacto = false): string {
  if (!segundos || segundos <= 0) return compacto ? '' : 'Sin tiempo medido';
  const horas = Math.floor(segundos / 3600);
  const min = Math.floor((segundos % 3600) / 60);
  const seg = segundos % 60;
  if (horas > 0) return `${horas}h ${min > 0 ? `${min}m` : '00m'}`;
  if (min > 0) return compacto ? `${min} min` : `${min} min${seg > 0 && min < 10 ? ` ${seg}s` : ''}`;
  return `${seg} s`;
}

function colorConAlpha(hex: string | undefined, alphaHex: string, fallback: string): string {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex.trim())) return fallback;
  return `${hex.trim()}${alphaHex}`;
}

type ResumenMarcaEjercicio = {
  nombre: string;
  marca: string;
  valorPrimario: number;
  unidad: 'kg' | 'pl' | 'min' | 'reps';
  esUnilateral: boolean;
  esCardio: boolean;
};

function resumirMarcaEjercicio(ejercicio: EjercicioRegistro): ResumenMarcaEjercicio | null {
  if (ejercicio.nombre.startsWith('📌')) return null;
  const info = parsearEjercicioInfo(ejercicio);
  const setsValidos = info.detallesSets.filter((s) => s.estado !== 'no_hecha');
  const fuente =
    setsValidos.filter((s) => s.completado).length > 0
      ? setsValidos.filter((s) => s.completado)
      : setsValidos;

  if (info.esCardio) {
    const tiempoTotal = fuente.reduce(
      (acc, s) => acc + parsearTiempoAMinutos(s.tiempoCardio),
      0
    );
    if (tiempoTotal <= 0 && !ejercicio.completado) return null;
    const splitDestacado = fuente.find((s) => Boolean(formatearPreviaSplitCardio(s)));
    const marca =
      tiempoTotal > 0
        ? formatearTiempoCardioCompacto(tiempoTotal)
        : splitDestacado
        ? formatearPreviaSplitCardio(splitDestacado) || 'Completado'
        : 'Completado';
    return {
      nombre: info.nombreLimpio,
      marca,
      valorPrimario: tiempoTotal,
      unidad: 'min',
      esUnilateral: false,
      esCardio: true,
    };
  }

  let mejorKgD = 0;
  let repsMejorKgD = 0;
  let mejorKgI = 0;
  let repsMejorKgI = 0;
  let mejorPlD = 0;
  let repsMejorPlD = 0;
  let mejorPlI = 0;
  let repsMejorPlI = 0;
  let mejorReps = 0;

  for (const s of fuente) {
    const kgD = Number((s.pesoD || '').replace(',', '.')) || 0;
    const kgI = Number((s.pesoI || '').replace(',', '.')) || 0;
    const rD = Number(s.repsD) || 0;
    const rI = Number(s.repsI) || rD;
    const plD = Number(s.placasD) || 0;
    const plI = Number(s.placasI) || 0;

    if (kgD > mejorKgD || (kgD === mejorKgD && rD > repsMejorKgD)) {
      mejorKgD = kgD;
      repsMejorKgD = rD;
    }
    if (kgI > mejorKgI || (kgI === mejorKgI && rI > repsMejorKgI)) {
      mejorKgI = kgI;
      repsMejorKgI = rI;
    }
    if (plD > mejorPlD || (plD === mejorPlD && rD > repsMejorPlD)) {
      mejorPlD = plD;
      repsMejorPlD = rD;
    }
    if (plI > mejorPlI || (plI === mejorPlI && rI > repsMejorPlI)) {
      mejorPlI = plI;
      repsMejorPlI = rI;
    }
    mejorReps = Math.max(mejorReps, rD, rI);
  }

  if (mejorKgD <= 0 && Number(ejercicio.peso) > 0) {
    mejorKgD = Number(ejercicio.peso);
    repsMejorKgD = Number(ejercicio.repeticiones) || 0;
  }
  if (mejorReps <= 0 && Number(ejercicio.repeticiones) > 0) {
    mejorReps = Number(ejercicio.repeticiones);
  }

  const maxPl = Math.max(mejorPlD, mejorPlI);
  const maxKg = Math.max(mejorKgD, mejorKgI);

  if (maxPl > 0 && maxKg <= 0) {
    if (info.esUnilateral && mejorPlI > 0 && (mejorPlD !== mejorPlI || repsMejorPlD !== repsMejorPlI)) {
      return {
        nombre: info.nombreLimpio,
        marca: `D ${mejorPlD}pl×${repsMejorPlD || '—'} · I ${mejorPlI}pl×${repsMejorPlI || '—'}`,
        valorPrimario: maxPl,
        unidad: 'pl',
        esUnilateral: true,
        esCardio: false,
      };
    }
    const reps = mejorPlD >= mejorPlI ? repsMejorPlD : repsMejorPlI;
    return {
      nombre: info.nombreLimpio,
      marca: `${maxPl} pl${reps > 0 ? ` × ${reps}` : ''}${info.esUnilateral ? ' D/I' : ''}`,
      valorPrimario: maxPl,
      unidad: 'pl',
      esUnilateral: info.esUnilateral,
      esCardio: false,
    };
  }

  if (maxKg > 0) {
    if (info.esUnilateral && mejorKgI > 0 && (mejorKgD !== mejorKgI || repsMejorKgD !== repsMejorKgI)) {
      return {
        nombre: info.nombreLimpio,
        marca: `D ${mejorKgD}k×${repsMejorKgD || '—'} · I ${mejorKgI}k×${repsMejorKgI || '—'}`,
        valorPrimario: maxKg,
        unidad: 'kg',
        esUnilateral: true,
        esCardio: false,
      };
    }
    const reps = mejorKgD >= mejorKgI ? repsMejorKgD : repsMejorKgI;
    return {
      nombre: info.nombreLimpio,
      marca: `${maxKg} kg${reps > 0 ? ` × ${reps}` : ''}${info.esUnilateral ? ' D/I' : ''}`,
      valorPrimario: maxKg,
      unidad: 'kg',
      esUnilateral: info.esUnilateral,
      esCardio: false,
    };
  }

  if (mejorReps > 0) {
    return {
      nombre: info.nombreLimpio,
      marca: `${mejorReps} reps${info.esUnilateral ? ' D/I' : ''}`,
      valorPrimario: mejorReps,
      unidad: 'reps',
      esUnilateral: info.esUnilateral,
      esCardio: false,
    };
  }

  if (ejercicio.completado || info.seriesCompletadas > 0) {
    return {
      nombre: info.nombreLimpio,
      marca: `${info.seriesCompletadas}/${info.totalSeries} series`,
      valorPrimario: 0,
      unidad: 'reps',
      esUnilateral: info.esUnilateral,
      esCardio: false,
    };
  }

  return null;
}

// ── Micro-componentes animados ────────────────────────────────────────────────

function BarraProgresoAnimada({
  porcentaje,
  color,
}: {
  porcentaje: number;
  color: string;
}) {
  const reducir = useReducedMotion();
  const ancho = useSharedValue(reducir ? porcentaje : 0);

  useEffect(() => {
    const destino = Math.max(0, Math.min(100, porcentaje));
    if (reducir) {
      ancho.value = destino;
      return;
    }
    ancho.value = withTiming(destino, {
      duration: 620,
      easing: Easing.out(Easing.cubic),
    });
  }, [porcentaje, reducir, ancho]);

  const estiloAnimado = useAnimatedStyle(() => ({
    width: `${ancho.value}%`,
  }));

  return (
    <View style={styles.progresoPista}>
      <Animated.View
        style={[
          styles.progresoRelleno,
          { backgroundColor: color },
          estiloAnimado,
        ]}
      />
    </View>
  );
}

function PulsoVivo({ color }: { color: string }) {
  const reducir = useReducedMotion();
  const opacidad = useSharedValue(1);

  useEffect(() => {
    if (reducir) {
      cancelAnimation(opacidad);
      opacidad.value = 1;
      return;
    }
    opacidad.value = withRepeat(
      withTiming(0.32, { duration: 850, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
    return () => cancelAnimation(opacidad);
  }, [reducir, opacidad]);

  const estilo = useAnimatedStyle(() => ({
    opacity: opacidad.value,
  }));

  return (
    <Animated.View
      style={[styles.pulsoPunto, { backgroundColor: color }, estilo]}
    />
  );
}

function AnilloProgresoPlan({
  hechos,
  objetivo,
  porcentaje,
}: {
  hechos: number;
  objetivo: number;
  porcentaje: number;
}) {
  const radio = 23;
  const circunferencia = 2 * Math.PI * radio;
  const avance = Math.max(0, Math.min(100, porcentaje));
  const strokeDashoffset = circunferencia - (avance / 100) * circunferencia;

  return (
    <View style={styles.anilloWrap}>
      <Svg width={58} height={58} viewBox="0 0 58 58">
        <Defs>
          <SvgLinearGradient id="gradAnilloPlan" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={noir.info} />
            <Stop offset="100%" stopColor={noir.mint} />
          </SvgLinearGradient>
        </Defs>
        <Circle
          cx="29"
          cy="29"
          r={radio}
          stroke="rgba(255, 255, 255, 0.09)"
          strokeWidth={5}
          fill="none"
        />
        {avance > 0 && (
          <Circle
            cx="29"
            cy="29"
            r={radio}
            stroke="url(#gradAnilloPlan)"
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circunferencia} ${circunferencia}`}
            strokeDashoffset={strokeDashoffset}
            transform="rotate(-90 29 29)"
          />
        )}
      </Svg>
      <View style={styles.anilloCentro}>
        <Text style={styles.anilloValor}>
          {objetivo > 0 ? `${hechos}/${objetivo}` : `${hechos}`}
        </Text>
        <Text style={styles.anilloSub}>
          {objetivo > 0 ? `${avance}%` : 'sem'}
        </Text>
      </View>
    </View>
  );
}

// ── Tarjetas de historial y desglose de ejercicios realizados ─────────────────

function FilaEntrenamiento({
  item,
  referenciaISO,
  indice = 0,
  onPress,
}: {
  item: EntrenamientoCompletado;
  referenciaISO: string;
  indice?: number;
  onPress: () => void;
}) {
  const reducir = useReducedMotion();
  const relativo = etiquetaRelativa(item.fecha, referenciaISO);
  const textoDuracion = formatearDuracion(item.duracionSegundos, true);

  return (
    <Animated.View
      entering={
        reducir
          ? undefined
          : FadeInDown.duration(260).delay(Math.min(indice * 45, 240))
      }
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          vibrarBoton();
          onPress();
        }}
        style={({ pressed }) => [
          styles.sesionCard,
          pressed && { opacity: 0.84, transform: [{ scale: 0.988 }] },
        ]}
      >
        <View style={styles.sesionIconoWrap}>
          <Ionicons name="checkmark-done" color={noir.mint} size={19} />
        </View>
        <View style={styles.sesionCuerpo}>
          <View style={styles.sesionTituloFila}>
            <Text style={styles.sesionNombre} numberOfLines={1}>
              {item.rutina_nombre || 'Entrenamiento'}
            </Text>
            {!!relativo && (
              <View style={styles.sesionRelativoPill}>
                <Text style={styles.sesionRelativoTexto}>{relativo}</Text>
              </View>
            )}
          </View>
          <Text style={styles.sesionMeta} numberOfLines={1}>
            {fechaVisible(item.fecha)}
          </Text>
          <View style={styles.sesionChipsFila}>
            {!!textoDuracion && (
              <View style={styles.metricaPill}>
                <Ionicons name="time-outline" size={12} color={noir.mint} />
                <Text style={styles.metricaPillTexto}>{textoDuracion}</Text>
              </View>
            )}
            {!!(item.plan_nombre || item.plan_id) && (
              <View style={styles.metricaPill}>
                <Ionicons name="layers-outline" size={11.5} color={noir.info} />
                <Text style={styles.metricaPillTexto}>
                  {item.plan_nombre || 'Plan anterior'}
                </Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons name="chevron-forward" color={noir.muted} size={18} />
      </Pressable>
    </Animated.View>
  );
}

function ComparacionEjercicio({
  ejercicio,
  registro,
  indice,
}: {
  ejercicio: EjercicioRegistro;
  registro: Registro;
  indice: number;
}) {
  const reducir = useReducedMotion();
  const info = parsearEjercicioInfo(ejercicio);
  const resumenMarca = resumirMarcaEjercicio(ejercicio);
  const [abierto, setAbierto] = useState(false);
  const [historial, setHistorial] = useState<SesionHistorialEjercicio[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);

  const unidad = resumenMarca?.unidad || 'kg';
  const valorActual = resumenMarca?.valorPrimario || 0;

  const anterior = historial?.find((s) => {
    if (s.esCardio !== info.esCardio) return false;
    if (info.esCardio) return s.tiempoTotalMin > 0;
    if (unidad === 'pl') return s.mejorPlacas > 0;
    if (unidad === 'kg') return s.mejorPeso > 0;
    return s.mejorReps > 0;
  });

  const valorAnterior = anterior
    ? info.esCardio
      ? anterior.tiempoTotalMin
      : unidad === 'pl'
      ? anterior.mejorPlacas
      : unidad === 'kg'
      ? anterior.mejorPeso
      : anterior.mejorReps
    : 0;
  const diferencia = anterior && valorActual > 0 && valorAnterior > 0 ? valorActual - valorAnterior : 0;

  const alternar = async () => {
    vibrarBoton();
    const siguiente = !abierto;
    setAbierto(siguiente);
    if (!siguiente || historial || cargando) return;
    setCargando(true);
    setError(false);
    try {
      const sesiones = await obtenerHistorialEjercicio(info.nombreLimpio, registro.id);
      setHistorial(sesiones.filter((s) => s.fecha < registro.fecha).slice(0, 4));
    } catch {
      setError(true);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Animated.View
      entering={
        reducir
          ? undefined
          : FadeInDown.duration(250).delay(Math.min(indice * 40, 220))
      }
      style={styles.ejercicioDetalleCard}
    >
      <Pressable
        accessibilityRole="button"
        onPress={alternar}
        style={styles.ejercicioDetalleHeader}
      >
        <View style={styles.ejercicioDetalleIcono}>
          <Ionicons
            name={info.esCardio ? 'heart-outline' : 'barbell-outline'}
            color={info.esCardio ? noir.mint : noir.info}
            size={16}
          />
        </View>
        <View style={styles.flex}>
          <Text style={styles.sesionNombre} numberOfLines={2}>
            {info.nombreLimpio}
          </Text>
          <Text style={styles.sesionMeta}>
            {info.esCardio
              ? 'Cardio'
              : info.esUnilateral
              ? 'Unilateral (D/I)'
              : 'Fuerza'}{' '}
            · {info.seriesCompletadas}/{info.totalSeries}{' '}
            {info.esCardio ? 'splits' : 'series'}
          </Text>
        </View>
        <View style={styles.ejercicioDetalleMarcaWrap}>
          {!!resumenMarca?.marca && (
            <Text style={styles.ejercicioDetalleMarca}>{resumenMarca.marca}</Text>
          )}
          <Ionicons
            name={abierto ? 'chevron-up' : 'chevron-down'}
            color={noir.muted}
            size={16}
          />
        </View>
      </Pressable>

      {abierto && (
        <View style={styles.seriesDesgloseCaja}>
          {info.detallesSets.length > 0 ? (
            info.detallesSets.map((s) => {
              const textoSerie =
                s.estado === 'no_hecha'
                  ? 'Omitida'
                  : info.esCardio
                  ? formatearPreviaSplitCardio(s) || s.resumen || 'Sin datos'
                  : s.resumen || 'Sin datos';
              return (
                <View key={s.setNum} style={styles.serieFila}>
                  <Text style={styles.serieNumBadge}>
                    {info.esCardio ? 'SPLIT' : 'SERIE'} {String(s.setNum).padStart(2, '0')}
                  </Text>
                  <Text style={styles.serieValorTexto}>{textoSerie}</Text>
                  {s.completado && s.estado !== 'no_hecha' && (
                    <Ionicons name="checkmark-circle" size={15} color={noir.mint} />
                  )}
                </View>
              );
            })
          ) : (
            <Text style={styles.sesionMeta}>
              {info.resumenVisual || 'Sin desglose individual de series'}
            </Text>
          )}

          {anterior && valorActual > 0 && valorAnterior > 0 && (
            <View
              style={[
                styles.comparacionDeltaPill,
                diferencia < 0 && styles.comparacionDeltaNegativa,
              ]}
            >
              <Ionicons
                name={
                  diferencia > 0
                    ? 'trending-up'
                    : diferencia < 0
                    ? 'trending-down'
                    : 'remove'
                }
                size={13}
                color={diferencia >= 0 ? noir.mint : noir.champagne}
              />
              <Text
                style={[
                  styles.comparacionDeltaTexto,
                  diferencia < 0 && { color: noir.champagne },
                ]}
              >
                {diferencia === 0
                  ? `Misma mejor marca que el ${fechaCortaVisible(anterior.fecha)}`
                  : `${diferencia > 0 ? '+' : ''}${Number(diferencia.toFixed(1))} ${unidad} vs. ${fechaCortaVisible(anterior.fecha)}`}
              </Text>
            </View>
          )}

          {cargando && <ActivityIndicator color={noir.info} size="small" />}
          {error && (
            <Text style={styles.sesionMeta}>
              No se pudo consultar el historial previo de este ejercicio.
            </Text>
          )}
          {historial && historial.length > 0 && (
            <View style={{ gap: 4, paddingTop: 2 }}>
              <Text style={styles.seccionKicker}>Sesiones previas</Text>
              {historial.map((s) => {
                const resumenPrevio = s.esCardio
                  ? [
                      s.tiempoTotalMin > 0
                        ? formatearTiempoCardioCompacto(s.tiempoTotalMin)
                        : '',
                      s.intensidadMedia > 0
                        ? `RPE ${s.intensidadMedia.toFixed(1)}`
                        : '',
                      s.distanciaTotalKm > 0
                        ? `${s.distanciaTotalKm.toFixed(2)} km`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : s.mejorPlacas > 0 && s.mejorPeso <= 0
                  ? `${s.mejorPlacas} pl${s.repsMejorPlacas > 0 ? ` × ${s.repsMejorPlacas}` : ''}${s.esUnilateral ? ' (D/I)' : ''}`
                  : s.mejorPeso > 0
                  ? `${s.mejorPeso} kg${s.repsMejorPeso > 0 ? ` × ${s.repsMejorPeso}` : ''}${s.esUnilateral ? ' (D/I)' : ''}`
                  : s.mejorReps > 0
                  ? `${s.mejorReps} reps`
                  : 'Completado';
                return (
                  <View key={s.id} style={styles.logroFila}>
                    <Text style={styles.sesionMeta}>{fechaCortaVisible(s.fecha)}</Text>
                    <Text style={styles.logroMarca}>{resumenPrevio}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}
    </Animated.View>
  );
}

function DetalleRegistro({
  item,
  registroPrecargado,
  onVerResumenRegistro,
}: {
  item: EntrenamientoCompletado;
  registroPrecargado?: Registro | null;
  onVerResumenRegistro?: (registro: Registro) => void;
}) {
  const [registroRemoto, setRegistroRemoto] = useState<Registro | null>(null);
  const [cargando, setCargando] = useState(!registroPrecargado);

  useEffect(() => {
    if (registroPrecargado) return;
    let vigente = true;
    registrosDeRango(item.fecha, item.fecha)
      .then((filas) => {
        if (vigente) {
          setRegistroRemoto(filas.find((r) => r.id === item.id) || null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [item.fecha, item.id, registroPrecargado]);

  const registro = registroPrecargado || registroRemoto;
  if (cargando && !registro) {
    return (
      <View style={styles.estadoVacioCaja}>
        <ActivityIndicator color={noir.info} />
        <Text style={styles.estadoVacioSub}>Cargando lo que realizaste…</Text>
      </View>
    );
  }
  if (!registro) {
    return (
      <View style={styles.estadoVacioCaja}>
        <Text style={styles.estadoVacioTitulo}>No se encontró el desglose</Text>
        <Text style={styles.estadoVacioSub}>
          No fue posible recuperar los ejercicios de esta sesión.
        </Text>
      </View>
    );
  }

  const nota = parsearNotasSesion(registro.notas);
  const ejercicios = ordenarPorOrdenSesion(
    (registro.ejercicios_registro || []).filter((e) => !e.nombre.startsWith('📌'))
  );
  let seriesHechas = 0;
  let seriesTotales = 0;
  for (const ej of ejercicios) {
    const info = parsearEjercicioInfo(ej);
    seriesHechas += info.seriesCompletadas;
    seriesTotales += info.totalSeries;
  }
  const duracionFinal = nota.duracionSegundos || item.duracionSegundos;

  return (
    <View style={styles.listaTarjetas}>
      <View style={styles.detalleResumenCard}>
        <Text style={styles.detalleFechaTexto}>
          ✓ SESIÓN COMPLETADA · {fechaVisible(registro.fecha)}
        </Text>
        <Text style={styles.heroNombrePlan}>
          {item.rutina_nombre ||
            registro.rutina_nombre ||
            registro.rutinas?.nombre ||
            'Entrenamiento'}
        </Text>

        <View style={styles.metricasPillsFila}>
          <View style={[styles.metricaPill, styles.metricaPillExito]}>
            <Ionicons name="time-outline" size={13} color={noir.mint} />
            <Text style={styles.metricaPillTexto}>
              {formatearDuracion(duracionFinal)}
            </Text>
          </View>
          {seriesTotales > 0 && (
            <View style={styles.metricaPill}>
              <Ionicons name="checkmark-done-outline" size={13} color={noir.info} />
              <Text style={styles.metricaPillTexto}>
                {seriesHechas}/{seriesTotales} series
              </Text>
            </View>
          )}
          <View style={styles.metricaPill}>
            <Ionicons name="barbell-outline" size={13} color={noir.platinum} />
            <Text style={styles.metricaPillTexto}>
              {ejercicios.length}{' '}
              {ejercicios.length === 1 ? 'ejercicio' : 'ejercicios'}
            </Text>
          </View>
        </View>

        {!!nota.nota && <Text style={styles.detalleNotaTexto}>{nota.nota}</Text>}

        {onVerResumenRegistro && (
          <View style={styles.rutinaAccionesFila}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                vibrarBoton();
                onVerResumenRegistro(registro);
              }}
              style={({ pressed }) => [
                styles.accionPrimariaBtn,
                styles.accionPrimariaBtnExito,
                pressed && { opacity: 0.82 },
              ]}
            >
              <Ionicons name="trophy-outline" size={14} color={noir.mint} />
              <Text style={styles.accionPrimariaTexto}>
                Abrir tarjeta de resumen
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.seccionCabeceraFila}>
        <Text style={styles.seccionKicker}>Ejercicios realizados</Text>
        <Text style={styles.seccionSub}>Toca uno para ver series y progreso</Text>
      </View>

      {ejercicios.map((e, idx) => (
        <ComparacionEjercicio
          key={e.id}
          ejercicio={e}
          registro={registro}
          indice={idx}
        />
      ))}
    </View>
  );
}

// ── Estado evaluado por rutina dentro del Plan Activo ─────────────────────────

type EstadoRutinaPlan =
  | 'completada'
  | 'en_curso'
  | 'proxima'
  | 'pendiente'
  | 'omitida';

type RutinaPlanEvaluada = {
  rutina: Rutina;
  estado: EstadoRutinaPlan;
  fechaSugeridaISO: string | null;
  etiquetaDia: string;
  relativoDia: string;
  entrenamientoSemana: EntrenamientoCompletado | null;
  registroSemana: Registro | null;
  vecesCompletadaPlan: number;
  ultimaSesionPrevia: EntrenamientoCompletado | null;
  duracionSegundos?: number;
  seriesHechas: number;
  seriesTotales: number;
  ejerciciosPlaneados: string[];
  logrosDestacados: ResumenMarcaEjercicio[];
};

type Props = {
  vistaInicial: VistaActividad;
  datos: DatosActividad | null;
  hoy: Date;
  registrosSemana?: Registro[];
  sesionActivaInfo?: SesionActivaInfo | null;
  onClose: () => void;
  onIrADia?: (fecha: Date) => void;
  onIniciarRutina?: (registro: Registro) => void;
  onReanudarActiva?: () => void;
  onVerResumenRegistro?: (registro: Registro) => void;
};

export default function DetalleActividadModal({
  vistaInicial,
  datos,
  hoy,
  registrosSemana = [],
  sesionActivaInfo = null,
  onClose,
  onIrADia,
  onIniciarRutina,
  onReanudarActiva,
  onVerResumenRegistro,
}: Props) {
  const { topInset, safeBottom, gutter, contentMaxWidth } = useLayout();
  const reducir = useReducedMotion();
  const [vista, setVista] = useState(vistaInicial);
  const [seleccionado, setSeleccionado] =
    useState<EntrenamientoCompletado | null>(null);
  const [tabPlan, setTabPlan] = useState<'semana' | 'realizado'>('semana');
  const [rutinaExpandidaId, setRutinaExpandidaId] = useState<string | null>(null);
  const [agendandoSemana, setAgendandoSemana] = useState(false);

  // Filtros del historial global
  const [periodo, setPeriodo] = useState<'todos' | 'semana' | 'mes' | 'rango'>('todos');
  const [planFiltro, setPlanFiltro] = useState('todos');
  const [desde, setDesde] = useState(aISO(subDays(hoy, 30)));
  const [hasta, setHasta] = useState(aISO(hoy));
  const [limite, setLimite] = useState(30);

  const actividad = useMemo(() => calcularActividad(datos, hoy), [datos, hoy]);
  const planActivo = datos?.planActivo || null;
  const colorPlan = planActivo?.color || noir.info;
  const iconoPlan = ((planActivo?.icono as IoniconName) || 'layers-outline') as IoniconName;

  // Entrenamientos históricos que pertenecen al plan activo
  const entrenamientosDelPlan = planActivo
    ? actividad.entrenamientos.filter((e) => e.plan_id === planActivo.id)
    : [];

  const entrenamientosPlanEstaSemana = entrenamientosDelPlan.filter((e) =>
    actividad.dias.includes(e.fecha)
  );

  // Evaluación inteligente de cada rutina del plan activo
  const rutinasEvaluadas: RutinaPlanEvaluada[] = (() => {
    if (!planActivo || !datos?.rutinasPlan?.length) return [];
    const usadasEntrenoIds = new Set<string>();
    let proximaAsignada = false;

    return datos.rutinasPlan.map((rutina) => {
      const claveNombre = normalizarClave(rutina.nombre);
      const diaIdx =
        rutina.dia_sugerido != null &&
        rutina.dia_sugerido >= 0 &&
        rutina.dia_sugerido < 7
          ? rutina.dia_sugerido
          : null;
      const fechaSugeridaISO = diaIdx != null ? actividad.dias[diaIdx] : null;
      const etiquetaDia =
        diaIdx != null && fechaSugeridaISO
          ? fechaVisible(fechaSugeridaISO)
          : 'Flexible · Sin día fijo';
      const relativoDia = fechaSugeridaISO
        ? etiquetaRelativa(fechaSugeridaISO, actividad.fechaHoy)
        : '';

      // Coincidencia con sesiones completadas esta semana
      const entrenoSemana =
        actividad.entrenamientos.find(
          (e) =>
            !usadasEntrenoIds.has(e.id) &&
            actividad.dias.includes(e.fecha) &&
            (e.rutina_id === rutina.id ||
              (claveNombre && normalizarClave(e.rutina_nombre) === claveNombre))
        ) || null;
      if (entrenoSemana) usadasEntrenoIds.add(entrenoSemana.id);

      // Coincidencia con el registro completo de la semana en memoria (completado o programado)
      const registroCoincidente =
        (entrenoSemana
          ? registrosSemana.find((r) => r.id === entrenoSemana.id)
          : null) ||
        registrosSemana.find(
          (r) =>
            r.rutina_id === rutina.id ||
            (claveNombre &&
              normalizarClave(r.rutina_nombre || r.rutinas?.nombre) === claveNombre)
        ) ||
        null;

      const enCurso = Boolean(
        sesionActivaInfo &&
          ((registroCoincidente &&
            sesionActivaInfo.registroId === registroCoincidente.id) ||
            (claveNombre &&
              normalizarClave(sesionActivaInfo.nombreRutina) === claveNombre))
      );

      const completadaEstaSemana = Boolean(
        entrenoSemana || registroCoincidente?.completado
      );

      // Historial acumulado de esta rutina específica
      const historialRutina = entrenamientosDelPlan.filter(
        (e) =>
          e.rutina_id === rutina.id ||
          (claveNombre && normalizarClave(e.rutina_nombre) === claveNombre)
      );
      const ultimaSesionPrevia =
        historialRutina.find((e) => !actividad.dias.includes(e.fecha)) || null;

      // Métricas de series y logros reales si tenemos el Registro de la semana
      let seriesHechas = 0;
      let seriesTotales = 0;
      const logrosDestacados: ResumenMarcaEjercicio[] = [];

      if (registroCoincidente) {
        const ejs = ordenarPorOrdenSesion(
          (registroCoincidente.ejercicios_registro || []).filter(
            (e) => !e.nombre.startsWith('📌')
          )
        );
        for (const ej of ejs) {
          const info = parsearEjercicioInfo(ej);
          seriesHechas += info.seriesCompletadas;
          seriesTotales += info.totalSeries;
          if (completadaEstaSemana || enCurso) {
            const marca = resumirMarcaEjercicio(ej);
            if (marca && logrosDestacados.length < 3) {
              logrosDestacados.push(marca);
            }
          }
        }
      } else {
        for (const ej of rutina.ejercicios_rutina || []) {
          seriesTotales += Math.max(1, Number(ej.series) || 3);
        }
      }

      if (enCurso && sesionActivaInfo && sesionActivaInfo.totalSeries > 0) {
        seriesHechas = sesionActivaInfo.seriesCompletadas;
        seriesTotales = sesionActivaInfo.totalSeries;
      }

      const ejerciciosPlaneados = (rutina.ejercicios_rutina || []).map(
        (e) => parsearEjercicioInfo({ nombre: e.nombre, completado: false }).nombreLimpio
      );

      const duracionSegundos =
        entrenoSemana?.duracionSegundos ||
        (registroCoincidente
          ? parsearNotasSesion(registroCoincidente.notas).duracionSegundos
          : undefined) ||
        undefined;

      let estado: EstadoRutinaPlan = 'pendiente';
      if (enCurso) {
        estado = 'en_curso';
      } else if (completadaEstaSemana) {
        estado = 'completada';
      } else if (fechaSugeridaISO && fechaSugeridaISO < actividad.fechaHoy) {
        estado = 'omitida';
      } else if (!proximaAsignada) {
        estado = 'proxima';
        proximaAsignada = true;
      }

      return {
        rutina,
        estado,
        fechaSugeridaISO,
        etiquetaDia,
        relativoDia,
        entrenamientoSemana:
          entrenoSemana ||
          (completadaEstaSemana && registroCoincidente
            ? {
                id: registroCoincidente.id,
                fecha: registroCoincidente.fecha,
                rutina_id: registroCoincidente.rutina_id,
                rutina_nombre:
                  registroCoincidente.rutina_nombre ||
                  registroCoincidente.rutinas?.nombre ||
                  rutina.nombre,
                plan_id: planActivo.id,
                plan_nombre: planActivo.nombre,
                duracionSegundos,
              }
            : null),
        registroSemana: registroCoincidente,
        vecesCompletadaPlan: historialRutina.length,
        ultimaSesionPrevia,
        duracionSegundos,
        seriesHechas,
        seriesTotales,
        ejerciciosPlaneados,
        logrosDestacados,
      };
    });
  })();

  // Si todas las futuras ya pasaron pero quedó alguna omitida, marcar la primera omitida como sugerida si no hubo próxima
  const objetivoSemanal =
    actividad.diasPlan > 0
      ? actividad.diasPlan
      : datos?.rutinasPlan?.length || 0;
  const completadasSemanaCount =
    rutinasEvaluadas.filter((r) => r.estado === 'completada').length ||
    new Set(entrenamientosPlanEstaSemana.map((e) => e.fecha)).size;
  const progresoSemanaPct =
    objetivoSemanal > 0
      ? Math.min(100, Math.round((completadasSemanaCount / objetivoSemanal) * 100))
      : 0;

  // Tiempo total entrenado esta semana y promedio histórico del plan
  const segundosSemanaPlan = entrenamientosPlanEstaSemana.reduce(
    (acc, e) => acc + (e.duracionSegundos || 0),
    0
  );
  const sesionesConTiempo = entrenamientosDelPlan.filter(
    (e) => (e.duracionSegundos || 0) > 0
  );
  const promedioSegundosPlan =
    sesionesConTiempo.length > 0
      ? Math.round(
          sesionesConTiempo.reduce((acc, e) => acc + (e.duracionSegundos || 0), 0) /
            sesionesConTiempo.length
        )
      : 0;

  // Detectar si quedan días sugeridos desde hoy en adelante sin registro programado en la semana
  const diasSinAgendarCount =
    registrosSemana.length > 0
      ? rutinasEvaluadas.filter(
          (r) =>
            r.estado !== 'completada' &&
            r.estado !== 'en_curso' &&
            r.fechaSugeridaISO &&
            r.fechaSugeridaISO >= actividad.fechaHoy &&
            !registrosSemana.some(
              (reg) =>
                reg.fecha === r.fechaSugeridaISO &&
                Boolean(reg.rutina_id || reg.rutina_nombre || reg.rutinas?.nombre)
            )
        ).length
      : 0;

  // Mensaje inteligente contextual ("Coach Insight")
  const insightPlan = (() => {
    const enCurso = rutinasEvaluadas.find((r) => r.estado === 'en_curso');
    if (enCurso) {
      return {
        exito: false,
        icono: 'radio-button-on' as IoniconName,
        titulo: `${enCurso.rutina.nombre} en curso`,
        cuerpo:
          enCurso.seriesTotales > 0
            ? `Llevas ${enCurso.seriesHechas}/${enCurso.seriesTotales} series registradas. Retómala cuando quieras.`
            : 'Tienes una sesión activa abierta ahora mismo.',
      };
    }

    if (objetivoSemanal > 0 && completadasSemanaCount >= objetivoSemanal) {
      return {
        exito: true,
        icono: 'trophy' as IoniconName,
        titulo: '¡Semana del plan completada al 100%!',
        cuerpo: `Cumpliste las ${completadasSemanaCount} sesiones de ${planActivo?.nombre || 'tu plan'} esta semana.`,
      };
    }

    const hechaHoy = rutinasEvaluadas.find(
      (r) =>
        r.estado === 'completada' &&
        r.entrenamientoSemana?.fecha === actividad.fechaHoy
    );
    const proxima = rutinasEvaluadas.find((r) => r.estado === 'proxima');
    if (hechaHoy) {
      const tiempoHoy = formatearDuracion(hechaHoy.duracionSegundos, true);
      const sigTexto = proxima
        ? ` Próxima sesión: ${proxima.rutina.nombre} (${proxima.etiquetaDia.toLowerCase()}).`
        : '';
      return {
        exito: true,
        icono: 'sparkles' as IoniconName,
        titulo: `Hoy cumpliste ${hechaHoy.rutina.nombre}${tiempoHoy ? ` (${tiempoHoy})` : ''}`,
        cuerpo: `Llevas ${completadasSemanaCount} de ${objetivoSemanal} entrenos esta semana.${sigTexto}`,
      };
    }

    if (proxima && proxima.fechaSugeridaISO === actividad.fechaHoy) {
      return {
        exito: false,
        icono: 'flash' as IoniconName,
        titulo: `Hoy toca ${proxima.rutina.nombre}`,
        cuerpo: `${proxima.ejerciciosPlaneados.length} ejercicios preparados (${proxima.seriesTotales} series) para sumar la sesión ${completadasSemanaCount + 1}/${objetivoSemanal}.`,
      };
    }

    const omitida = rutinasEvaluadas.find((r) => r.estado === 'omitida');
    if (omitida) {
      return {
        exito: false,
        icono: 'calendar-outline' as IoniconName,
        titulo: `${omitida.rutina.nombre} quedó pendiente`,
        cuerpo: proxima
          ? `Estaba sugerida el ${omitida.etiquetaDia.toLowerCase()}. Puedes recuperarla hoy o seguir con ${proxima.rutina.nombre}.`
          : `Estaba sugerida el ${omitida.etiquetaDia.toLowerCase()}. Aún estás a tiempo de completarla esta semana.`,
      };
    }

    if (proxima) {
      return {
        exito: false,
        icono: 'compass-outline' as IoniconName,
        titulo: `Siguiente objetivo: ${proxima.rutina.nombre}`,
        cuerpo: `Programada para ${proxima.etiquetaDia.toLowerCase()} · llevas ${completadasSemanaCount}/${objetivoSemanal} esta semana.`,
      };
    }

    return null;
  })();

  // Filtros para Historial / Día / Semana
  const mapaPlanes = new Map<string, string>();
  actividad.entrenamientos.forEach((e) => {
    if (e.plan_id) {
      mapaPlanes.set(
        e.plan_id,
        e.plan_nombre ||
          (planActivo?.id === e.plan_id ? planActivo.nombre : 'Plan anterior')
      );
    }
  });
  const planes = [...mapaPlanes.entries()];
  const rangoValido =
    /^\d{4}-\d{2}-\d{2}$/.test(desde) &&
    /^\d{4}-\d{2}-\d{2}$/.test(hasta) &&
    isValid(parseISO(desde)) &&
    isValid(parseISO(hasta)) &&
    desde <= hasta;

  const listaFiltrada = actividad.entrenamientos.filter((e) => {
    if (vista.tipo === 'dia' && e.fecha !== vista.fecha) return false;
    if (vista.tipo === 'semana' && !actividad.dias.includes(e.fecha)) return false;
    if (vista.tipo === 'plan' && e.plan_id !== planActivo?.id) return false;
    if (
      planFiltro !== 'todos' &&
      (planFiltro === 'sin_plan' ? !!e.plan_id : e.plan_id !== planFiltro)
    ) {
      return false;
    }
    if (periodo === 'semana' && !actividad.dias.includes(e.fecha)) return false;
    if (periodo === 'mes' && e.fecha < aISO(subDays(hoy, 29))) return false;
    if (periodo === 'rango' && (!rangoValido || e.fecha < desde || e.fecha > hasta)) {
      return false;
    }
    return true;
  });

  const irHistorial = (filtro = 'todos') => {
    vibrarBoton();
    setPlanFiltro(filtro);
    setPeriodo('todos');
    setLimite(30);
    setVista({ tipo: 'historial' });
    setSeleccionado(null);
  };

  const volver = () => {
    vibrarBoton();
    if (seleccionado) {
      setSeleccionado(null);
      return;
    }
    if (vista.tipo !== vistaInicial.tipo || vista.fecha !== vistaInicial.fecha) {
      setVista(vistaInicial);
      setPlanFiltro('todos');
      setPeriodo('todos');
      return;
    }
    onClose();
  };

  const programarRestoSemana = async () => {
    if (!planActivo || agendandoSemana) return;
    vibrarBoton();
    setAgendandoSemana(true);
    try {
      await aplicarPlanASemana(planActivo.id, hoy, { reemplazar: false });
      emitirCambioDatos();
    } catch (err) {
      console.warn('Error agendando semana desde Plan activo:', err);
    } finally {
      setAgendandoSemana(false);
    }
  };

  const mostrarListaGenerica =
    vista.tipo !== 'pendientes' && vista.tipo !== 'plan';
  const disponible = datos && datos.estadoHistorial !== 'sin_datos';
  const registroSeleccionadoEnMemoria = seleccionado
    ? registrosSemana.find((r) => r.id === seleccionado.id) || null
    : null;

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={volver}
      presentationStyle="fullScreen"
    >
      <View
        style={[
          styles.pantalla,
          { paddingTop: topInset, paddingBottom: safeBottom },
        ]}
      >
        <LinearGradient
          colors={[
            colorConAlpha(
              seleccionado ? noir.mint : colorPlan,
              '22',
              'rgba(92, 200, 255, 0.14)'
            ),
            'rgba(10, 12, 17, 0.45)',
            'rgba(4, 5, 7, 0)',
          ]}
          style={styles.haloSuperior}
        />

        <View
          style={[
            styles.contenido,
            { maxWidth: contentMaxWidth, paddingHorizontal: gutter },
          ]}
        >
          {/* CABECERA NOIR PEARL */}
          <View style={styles.cabecera}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver o cerrar"
              onPress={volver}
              style={({ pressed }) => [
                styles.botonCerrar,
                pressed && { opacity: 0.78, transform: [{ scale: 0.94 }] },
              ]}
            >
              <Ionicons
                name={
                  seleccionado || vista.tipo !== vistaInicial.tipo
                    ? 'arrow-back'
                    : 'close'
                }
                color={noir.text}
                size={20}
              />
            </Pressable>

            <View style={styles.cabeceraTextos}>
              <View style={styles.kickerFila}>
                <View
                  style={[
                    styles.kickerPunto,
                    {
                      backgroundColor: seleccionado ? noir.mint : colorPlan,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.kickerTexto,
                    { color: seleccionado ? noir.mint : noir.info },
                  ]}
                  numberOfLines={1}
                >
                  {seleccionado
                    ? 'LO QUE HICISTE · DESGLOSE'
                    : vista.tipo === 'plan'
                    ? `HASTA ${fechaCortaVisible(actividad.fechaHoy).toUpperCase()}`
                    : 'REGISTRO DE ACTIVIDAD'}
                </Text>
              </View>
              <Text style={styles.titulo} numberOfLines={1}>
                {seleccionado
                  ? seleccionado.rutina_nombre || 'Entrenamiento'
                  : TITULO_VISTA[vista.tipo]}
              </Text>
            </View>

            {!seleccionado && vista.tipo === 'plan' && planActivo && (
              <Pressable
                accessibilityRole="button"
                onPress={() => irHistorial(planActivo.id)}
                style={({ pressed }) => [
                  styles.botonHistorialHeader,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons name="time-outline" size={14} color={noir.info} />
                <Text style={styles.botonHistorialHeaderTexto}>Historial</Text>
              </Pressable>
            )}
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scroll}
          >
            {seleccionado ? (
              <DetalleRegistro
                key={seleccionado.id}
                item={seleccionado}
                registroPrecargado={registroSeleccionadoEnMemoria}
                onVerResumenRegistro={
                  onVerResumenRegistro
                    ? (reg) => {
                        onClose();
                        setTimeout(() => onVerResumenRegistro(reg), 120);
                      }
                    : undefined
                }
              />
            ) : (
              <>
                {!disponible && (
                  <View style={styles.avisoBanner}>
                    <Ionicons
                      name="cloud-offline-outline"
                      size={16}
                      color={noir.champagne}
                    />
                    <Text style={styles.avisoTexto}>
                      El historial todavía se está sincronizando.
                    </Text>
                  </View>
                )}
                {datos?.estadoHistorial === 'cache' && (
                  <View style={styles.avisoBanner}>
                    <Ionicons
                      name="phone-portrait-outline"
                      size={16}
                      color={noir.champagne}
                    />
                    <Text style={styles.avisoTexto}>
                      Mostrando datos guardados en caché local del dispositivo.
                    </Text>
                  </View>
                )}

                {/* ═══════════════════════════════════════════════════════════
                    VISTA PRINCIPAL: PLAN ACTIVO INTELIGENTE Y DINÁMICO
                   ═══════════════════════════════════════════════════════════ */}
                {vista.tipo === 'plan' && (
                  <>
                    {!planActivo ? (
                      <View style={styles.estadoVacioCaja}>
                        <Ionicons
                          name="layers-outline"
                          size={28}
                          color={noir.muted}
                        />
                        <Text style={styles.estadoVacioTitulo}>
                          No tienes un plan activo seleccionado
                        </Text>
                        <Text style={styles.estadoVacioSub}>
                          Activa uno de tus planes en la pestaña Rutinas para ver tu
                          progreso semanal, logros y sesiones sugeridas aquí.
                        </Text>
                      </View>
                    ) : (
                      <>
                        {/* 1. HERO CARD CON ANILLO, BARRA ANIMADA, MAPA L-D Y KPIS */}
                        <Animated.View
                          entering={
                            reducir ? undefined : FadeInDown.duration(280)
                          }
                          style={styles.heroCard}
                        >
                          <LinearGradient
                            colors={[
                              colorConAlpha(
                                colorPlan,
                                '24',
                                'rgba(92, 200, 255, 0.14)'
                              ),
                              'rgba(18, 22, 32, 0.35)',
                              'rgba(12, 15, 22, 0)',
                            ]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.heroGradiente}
                          />

                          <View style={styles.heroTopRow}>
                            <View style={styles.heroIdentidad}>
                              <View
                                style={[
                                  styles.heroIconoCaja,
                                  {
                                    backgroundColor: colorConAlpha(
                                      colorPlan,
                                      '20',
                                      'rgba(92, 200, 255, 0.13)'
                                    ),
                                    borderColor: colorConAlpha(
                                      colorPlan,
                                      '55',
                                      'rgba(92, 200, 255, 0.35)'
                                    ),
                                  },
                                ]}
                              >
                                <Ionicons
                                  name={iconoPlan}
                                  size={21}
                                  color={colorPlan}
                                />
                              </View>
                              <View style={styles.heroTitulos}>
                                <View style={styles.heroChipFila}>
                                  <View
                                    style={[
                                      styles.heroPlanPill,
                                      {
                                        backgroundColor: colorConAlpha(
                                          colorPlan,
                                          '1C',
                                          'rgba(92, 200, 255, 0.12)'
                                        ),
                                        borderColor: colorConAlpha(
                                          colorPlan,
                                          '48',
                                          'rgba(92, 200, 255, 0.3)'
                                        ),
                                      },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.heroPlanPillTexto,
                                        { color: colorPlan },
                                      ]}
                                    >
                                      {objetivoSemanal > 0
                                        ? `${objetivoSemanal} días / sem`
                                        : `${datos?.rutinasPlan.length || 0} rutinas`}
                                    </Text>
                                  </View>
                                  {!!planActivo.objetivo && (
                                    <View style={styles.heroObjetivoPill}>
                                      <Text
                                        style={styles.heroObjetivoTexto}
                                        numberOfLines={1}
                                      >
                                        {planActivo.objetivo}
                                      </Text>
                                    </View>
                                  )}
                                </View>
                                <Text
                                  style={styles.heroNombrePlan}
                                  numberOfLines={2}
                                >
                                  {planActivo.nombre}
                                </Text>
                              </View>
                            </View>

                            <AnilloProgresoPlan
                              hechos={completadasSemanaCount}
                              objetivo={objetivoSemanal}
                              porcentaje={progresoSemanaPct}
                            />
                          </View>

                          {!!planActivo.descripcion && (
                            <Text
                              style={styles.heroDescripcion}
                              numberOfLines={2}
                            >
                              {planActivo.descripcion}
                            </Text>
                          )}

                          {/* Barra animada de progreso semanal */}
                          <View style={styles.progresoBloque}>
                            <View style={styles.progresoEtiquetas}>
                              <Text style={styles.progresoLabelIzq}>
                                Cumplimiento semanal
                              </Text>
                              <Text
                                style={[
                                  styles.progresoLabelDer,
                                  progresoSemanaPct < 100 && { color: noir.info },
                                ]}
                              >
                                {completadasSemanaCount} de {objetivoSemanal}{' '}
                                completadas
                              </Text>
                            </View>
                            <BarraProgresoAnimada
                              porcentaje={progresoSemanaPct}
                              color={
                                progresoSemanaPct >= 100 ? noir.mint : noir.info
                              }
                            />
                          </View>

                          {/* Mapa semanal interactivo L M X J V S D */}
                          <View style={styles.semanaMapaFila}>
                            {actividad.dias.map((diaISO, idx) => {
                              const dObj = parseISO(diaISO);
                              const numDia = isValid(dObj) ? format(dObj, 'd') : '';
                              const esHoyCelda = diaISO === actividad.fechaHoy;
                              const entrenoPlanDia =
                                entrenamientosPlanEstaSemana.find(
                                  (e) => e.fecha === diaISO
                                );
                              const tieneRutinaSugerida = Boolean(
                                datos?.rutinasPlan.some(
                                  (r) => r.dia_sugerido === idx
                                )
                              );
                              const esOmitido =
                                tieneRutinaSugerida &&
                                !entrenoPlanDia &&
                                diaISO < actividad.fechaHoy;

                              return (
                                <Pressable
                                  key={diaISO}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${DIAS_SEMANA_NOMBRES[idx]} ${numDia}`}
                                  onPress={() => {
                                    vibrarBoton();
                                    if (entrenoPlanDia) {
                                      setSeleccionado(entrenoPlanDia);
                                    } else if (onIrADia && isValid(dObj)) {
                                      onClose();
                                      setTimeout(() => onIrADia(dObj), 100);
                                    }
                                  }}
                                  style={({ pressed }) => [
                                    styles.diaCelda,
                                    entrenoPlanDia && styles.diaCeldaCompletada,
                                    esOmitido && styles.diaCeldaOmitida,
                                    esHoyCelda &&
                                      !entrenoPlanDia &&
                                      styles.diaCeldaHoy,
                                    pressed && { opacity: 0.78 },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.diaLetra,
                                      esHoyCelda && { color: noir.info },
                                      entrenoPlanDia && { color: noir.mint },
                                    ]}
                                  >
                                    {DIAS_SEMANA_ABREV[idx]}
                                  </Text>
                                  <Text style={styles.diaNumero}>{numDia}</Text>
                                  <View style={styles.diaEstadoIconoWrap}>
                                    {entrenoPlanDia ? (
                                      <Ionicons
                                        name="checkmark-circle"
                                        size={13}
                                        color={noir.mint}
                                      />
                                    ) : esOmitido ? (
                                      <Ionicons
                                        name="alert-circle"
                                        size={12}
                                        color={noir.champagne}
                                      />
                                    ) : tieneRutinaSugerida ? (
                                      <View style={styles.diaPuntoProgramado} />
                                    ) : (
                                      <View style={styles.diaPuntoVacio} />
                                    )}
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>

                          {/* 3 KPIs inteligentes de lo que ya hiciste */}
                          <View style={styles.kpisFila}>
                            <View style={styles.kpiCaja}>
                              <Text style={styles.kpiEtiqueta}>Esta semana</Text>
                              <Text
                                style={[
                                  styles.kpiValor,
                                  completadasSemanaCount > 0 && {
                                    color: noir.mint,
                                  },
                                ]}
                              >
                                {completadasSemanaCount}/{objetivoSemanal}
                              </Text>
                              <Text style={styles.kpiSub}>
                                {Math.max(0, objetivoSemanal - completadasSemanaCount) ===
                                0
                                  ? 'Meta cumplida'
                                  : `Faltan ${Math.max(0, objetivoSemanal - completadasSemanaCount)}`}
                              </Text>
                            </View>

                            <View style={styles.kpiCaja}>
                              <Text style={styles.kpiEtiqueta}>Total del plan</Text>
                              <Text style={styles.kpiValor}>
                                {actividad.totalPlan}
                              </Text>
                              <Text style={styles.kpiSub}>
                                {actividad.totalPlan === 1
                                  ? 'sesión hecha'
                                  : 'sesiones hechas'}
                              </Text>
                            </View>

                            <View style={styles.kpiCaja}>
                              <Text style={styles.kpiEtiqueta}>
                                {segundosSemanaPlan > 0
                                  ? 'Tiempo sem.'
                                  : 'Media sesión'}
                              </Text>
                              <Text style={styles.kpiValor} numberOfLines={1}>
                                {segundosSemanaPlan > 0
                                  ? formatearDuracion(segundosSemanaPlan, true)
                                  : promedioSegundosPlan > 0
                                  ? formatearDuracion(promedioSegundosPlan, true)
                                  : '—'}
                              </Text>
                              <Text style={styles.kpiSub} numberOfLines={1}>
                                {segundosSemanaPlan > 0 && promedioSegundosPlan > 0
                                  ? `Media ${formatearDuracion(promedioSegundosPlan, true)}`
                                  : 'Tiempo efectivo'}
                              </Text>
                            </View>
                          </View>

                          {/* Coach Insight contextual */}
                          {insightPlan && (
                            <View
                              style={[
                                styles.insightCaja,
                                insightPlan.exito && styles.insightCajaExito,
                              ]}
                            >
                              <View style={styles.insightIcono}>
                                <Ionicons
                                  name={insightPlan.icono}
                                  size={15}
                                  color={
                                    insightPlan.exito ? noir.mint : noir.info
                                  }
                                />
                              </View>
                              <Text style={styles.insightTexto}>
                                <Text style={styles.insightDestacado}>
                                  {insightPlan.titulo}.{' '}
                                </Text>
                                {insightPlan.cuerpo}
                              </Text>
                            </View>
                          )}

                          {/* Acción inteligente si faltan días sugeridos por agendar */}
                          {diasSinAgendarCount > 0 && (
                            <View style={styles.programarBanner}>
                              <View style={styles.programarTextoWrap}>
                                <Text style={styles.programarTitulo}>
                                  {diasSinAgendarCount}{' '}
                                  {diasSinAgendarCount === 1
                                    ? 'día pendiente sin agendar'
                                    : 'días pendientes sin agendar'}
                                </Text>
                                <Text style={styles.programarSub}>
                                  Añádelos automáticamente a tu semana actual
                                </Text>
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                disabled={agendandoSemana}
                                onPress={programarRestoSemana}
                                style={({ pressed }) => [
                                  styles.programarBoton,
                                  pressed && { opacity: 0.8 },
                                ]}
                              >
                                {agendandoSemana ? (
                                  <ActivityIndicator
                                    size="small"
                                    color="#EFE9FF"
                                  />
                                ) : (
                                  <>
                                    <Ionicons
                                      name="sparkles-outline"
                                      size={13}
                                      color="#EFE9FF"
                                    />
                                    <Text style={styles.programarBotonTexto}>
                                      Agendar
                                    </Text>
                                  </>
                                )}
                              </Pressable>
                            </View>
                          )}
                        </Animated.View>

                        {/* 2. SELECTOR SEGMENTADO: RUTA SEMANAL vs LO QUE YA HICE */}
                        <View style={styles.segmentosWrap}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              vibrarBoton();
                              setTabPlan('semana');
                            }}
                            style={[
                              styles.segmentoBtn,
                              tabPlan === 'semana' && styles.segmentoBtnActivo,
                            ]}
                          >
                            <Ionicons
                              name="calendar-clear-outline"
                              size={14}
                              color={
                                tabPlan === 'semana' ? noir.info : noir.muted
                              }
                            />
                            <Text
                              style={[
                                styles.segmentoTexto,
                                tabPlan === 'semana' &&
                                  styles.segmentoTextoActivo,
                              ]}
                            >
                              Ruta semanal
                            </Text>
                            <View
                              style={[
                                styles.segmentoContador,
                                tabPlan === 'semana' &&
                                  styles.segmentoContadorActivo,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.segmentoContadorTexto,
                                  tabPlan === 'semana' &&
                                    styles.segmentoContadorTextoActivo,
                                ]}
                              >
                                {completadasSemanaCount}/{rutinasEvaluadas.length}
                              </Text>
                            </View>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              vibrarBoton();
                              setTabPlan('realizado');
                            }}
                            style={[
                              styles.segmentoBtn,
                              tabPlan === 'realizado' && styles.segmentoBtnActivo,
                            ]}
                          >
                            <Ionicons
                              name="checkmark-done-circle-outline"
                              size={15}
                              color={
                                tabPlan === 'realizado' ? noir.mint : noir.muted
                              }
                            />
                            <Text
                              style={[
                                styles.segmentoTexto,
                                tabPlan === 'realizado' &&
                                  styles.segmentoTextoActivo,
                              ]}
                            >
                              Lo que ya hice
                            </Text>
                            <View
                              style={[
                                styles.segmentoContador,
                                tabPlan === 'realizado' &&
                                  styles.segmentoContadorActivo,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.segmentoContadorTexto,
                                  tabPlan === 'realizado' &&
                                    styles.segmentoContadorTextoActivo,
                                ]}
                              >
                                {entrenamientosDelPlan.length}
                              </Text>
                            </View>
                          </Pressable>
                        </View>

                        {/* 3A. PESTAÑA: RUTA SEMANAL DEL PLAN (CON LO YA HECHO DESTACADO) */}
                        {tabPlan === 'semana' ? (
                          <View style={styles.listaTarjetas}>
                            {rutinasEvaluadas.map((item, idx) => {
                              const {
                                rutina,
                                estado,
                                fechaSugeridaISO,
                                etiquetaDia,
                                relativoDia,
                                entrenamientoSemana,
                                registroSemana,
                                vecesCompletadaPlan,
                                ultimaSesionPrevia,
                                duracionSegundos,
                                seriesHechas,
                                seriesTotales,
                                ejerciciosPlaneados,
                                logrosDestacados,
                              } = item;

                              const expandida = rutinaExpandidaId === rutina.id;
                              const esCompletada = estado === 'completada';
                              const esEnCurso = estado === 'en_curso';
                              const esProxima = estado === 'proxima';
                              const esOmitida = estado === 'omitida';
                              const esHoyRutina =
                                fechaSugeridaISO === actividad.fechaHoy;

                              const configEstado = esEnCurso
                                ? {
                                    texto: 'En curso',
                                    color: noir.champagne,
                                    estiloBadge: styles.estadoBadgeEnCurso,
                                    pulso: true,
                                  }
                                : esCompletada
                                ? {
                                    texto: 'Completada',
                                    color: noir.mint,
                                    estiloBadge: styles.estadoBadgeCompletada,
                                    pulso: false,
                                  }
                                : esProxima
                                ? {
                                    texto: esHoyRutina
                                      ? 'Hoy · Siguiente'
                                      : 'Próxima',
                                    color: noir.info,
                                    estiloBadge: styles.estadoBadgeProxima,
                                    pulso: esHoyRutina,
                                  }
                                : esOmitida
                                ? {
                                    texto: 'Sin registrar',
                                    color: noir.champagne,
                                    estiloBadge: styles.estadoBadgeOmitida,
                                    pulso: false,
                                  }
                                : {
                                    texto: 'Programada',
                                    color: noir.muted,
                                    estiloBadge: styles.estadoBadgePendiente,
                                    pulso: false,
                                  };

                              const textoDur = formatearDuracion(
                                duracionSegundos,
                                true
                              );
                              const fechaRealHecha =
                                entrenamientoSemana?.fecha &&
                                entrenamientoSemana.fecha !== fechaSugeridaISO
                                  ? `Hecha el ${fechaCortaVisible(entrenamientoSemana.fecha)}`
                                  : '';

                              return (
                                <Animated.View
                                  key={rutina.id}
                                  entering={
                                    reducir
                                      ? undefined
                                      : FadeInDown.duration(280).delay(
                                          Math.min(idx * 55, 250)
                                        )
                                  }
                                  style={[
                                    styles.rutinaCard,
                                    esCompletada && styles.rutinaCardCompletada,
                                    esEnCurso && styles.rutinaCardEnCurso,
                                    esProxima && styles.rutinaCardProxima,
                                    esOmitida && styles.rutinaCardOmitida,
                                  ]}
                                >
                                  {/* Cabecera de la rutina */}
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() => {
                                      vibrarBoton();
                                      if (esCompletada && entrenamientoSemana) {
                                        setSeleccionado(entrenamientoSemana);
                                      } else {
                                        setRutinaExpandidaId(
                                          expandida ? null : rutina.id
                                        );
                                      }
                                    }}
                                    style={styles.rutinaTopRow}
                                  >
                                    <View style={styles.rutinaTituloWrap}>
                                      <View style={styles.rutinaDiaFila}>
                                        <Ionicons
                                          name={
                                            esCompletada
                                              ? 'checkmark-circle'
                                              : 'calendar-outline'
                                          }
                                          size={13}
                                          color={
                                            esCompletada
                                              ? noir.mint
                                              : esProxima
                                              ? noir.info
                                              : noir.muted
                                          }
                                        />
                                        <Text style={styles.rutinaDiaTexto}>
                                          {etiquetaDia}
                                          {relativoDia ? ` · ${relativoDia}` : ''}
                                          {fechaRealHecha
                                            ? ` (${fechaRealHecha})`
                                            : ''}
                                        </Text>
                                      </View>
                                      <Text style={styles.rutinaNombre}>
                                        {rutina.nombre}
                                      </Text>
                                    </View>

                                    <View
                                      style={[
                                        styles.estadoBadge,
                                        configEstado.estiloBadge,
                                      ]}
                                    >
                                      {configEstado.pulso ? (
                                        <PulsoVivo color={configEstado.color} />
                                      ) : esCompletada ? (
                                        <Ionicons
                                          name="checkmark"
                                          size={11}
                                          color={noir.mint}
                                        />
                                      ) : null}
                                      <Text
                                        style={[
                                          styles.estadoBadgeTexto,
                                          { color: configEstado.color },
                                        ]}
                                      >
                                        {configEstado.texto}
                                      </Text>
                                    </View>
                                  </Pressable>

                                  {/* Chips de métricas de la rutina */}
                                  <View style={styles.metricasPillsFila}>
                                    {esCompletada && !!textoDur && (
                                      <View
                                        style={[
                                          styles.metricaPill,
                                          styles.metricaPillExito,
                                        ]}
                                      >
                                        <Ionicons
                                          name="time-outline"
                                          size={12}
                                          color={noir.mint}
                                        />
                                        <Text style={styles.metricaPillTexto}>
                                          {textoDur}
                                        </Text>
                                      </View>
                                    )}

                                    {(esCompletada || esEnCurso) &&
                                      seriesTotales > 0 && (
                                        <View
                                          style={[
                                            styles.metricaPill,
                                            esCompletada &&
                                              styles.metricaPillExito,
                                          ]}
                                        >
                                          <Ionicons
                                            name="layers-outline"
                                            size={12}
                                            color={
                                              esCompletada
                                                ? noir.mint
                                                : noir.champagne
                                            }
                                          />
                                          <Text style={styles.metricaPillTexto}>
                                            {seriesHechas}/{seriesTotales} series (
                                            {Math.round(
                                              (seriesHechas / seriesTotales) * 100
                                            )}
                                            %)
                                          </Text>
                                        </View>
                                      )}

                                    {!esCompletada && !esEnCurso && (
                                      <View style={styles.metricaPill}>
                                        <Ionicons
                                          name="barbell-outline"
                                          size={12}
                                          color={noir.info}
                                        />
                                        <Text style={styles.metricaPillTexto}>
                                          {ejerciciosPlaneados.length}{' '}
                                          {ejerciciosPlaneados.length === 1
                                            ? 'ejercicio'
                                            : 'ejercicios'}
                                          {seriesTotales > 0
                                            ? ` · ${seriesTotales} series`
                                            : ''}
                                        </Text>
                                      </View>
                                    )}

                                    {vecesCompletadaPlan > 0 && (
                                      <View style={styles.metricaPill}>
                                        <Ionicons
                                          name="repeat-outline"
                                          size={12}
                                          color={noir.platinum}
                                        />
                                        <Text style={styles.metricaPillTexto}>
                                          {vecesCompletadaPlan}{' '}
                                          {vecesCompletadaPlan === 1
                                            ? 'vez hecha'
                                            : 'veces hecha'}
                                        </Text>
                                      </View>
                                    )}

                                    {!esCompletada && ultimaSesionPrevia && (
                                      <View style={styles.metricaPill}>
                                        <Ionicons
                                          name="sparkles-outline"
                                          size={11.5}
                                          color={noir.lavender}
                                        />
                                        <Text style={styles.metricaPillTexto}>
                                          Última:{' '}
                                          {fechaCortaVisible(
                                            ultimaSesionPrevia.fecha
                                          )}
                                          {ultimaSesionPrevia.duracionSegundos
                                            ? ` · ${formatearDuracion(ultimaSesionPrevia.duracionSegundos, true)}`
                                            : ''}
                                        </Text>
                                      </View>
                                    )}
                                  </View>

                                  {/* BLOQUE DESTACADO: LO QUE YA HICISTE EN ESTA RUTINA */}
                                  {(esCompletada || esEnCurso) &&
                                    logrosDestacados.length > 0 && (
                                      <View style={styles.logrosCaja}>
                                        <Text style={styles.logrosTitulo}>
                                          {esEnCurso
                                            ? 'Progreso registrado hasta ahora'
                                            : 'Mejores marcas de esta sesión'}
                                        </Text>
                                        {logrosDestacados.map((logro) => (
                                          <View
                                            key={logro.nombre}
                                            style={styles.logroFila}
                                          >
                                            <Text
                                              style={styles.logroEjercicio}
                                              numberOfLines={1}
                                            >
                                              {logro.nombre}
                                            </Text>
                                            <Text style={styles.logroMarca}>
                                              {logro.marca}
                                            </Text>
                                          </View>
                                        ))}
                                      </View>
                                    )}

                                  {/* Vista previa de ejercicios en rutinas pendientes */}
                                  {!esCompletada &&
                                    ejerciciosPlaneados.length > 0 && (
                                      <View style={styles.ejerciciosPreviewFila}>
                                        {(expandida
                                          ? ejerciciosPlaneados
                                          : ejerciciosPlaneados.slice(0, 3)
                                        ).map((nombreEj, ejIdx) => (
                                          <View
                                            key={`${rutina.id}_ej_${ejIdx}`}
                                            style={styles.ejercicioChip}
                                          >
                                            <Text
                                              style={styles.ejercicioChipTexto}
                                              numberOfLines={1}
                                            >
                                              {nombreEj}
                                            </Text>
                                          </View>
                                        ))}
                                        {ejerciciosPlaneados.length > 3 && (
                                          <Pressable
                                            accessibilityRole="button"
                                            onPress={() => {
                                              vibrarBoton();
                                              setRutinaExpandidaId(
                                                expandida ? null : rutina.id
                                              );
                                            }}
                                            style={styles.ejercicioChip}
                                          >
                                            <Text
                                              style={[
                                                styles.ejercicioChipTexto,
                                                { color: noir.info },
                                              ]}
                                            >
                                              {expandida
                                                ? 'Ver menos'
                                                : `+${ejerciciosPlaneados.length - 3} más`}
                                            </Text>
                                          </Pressable>
                                        )}
                                      </View>
                                    )}

                                  {/* Acciones inteligentes por estado */}
                                  <View style={styles.rutinaAccionesFila}>
                                    {esCompletada && entrenamientoSemana ? (
                                      <>
                                        <Pressable
                                          accessibilityRole="button"
                                          onPress={() => {
                                            vibrarBoton();
                                            setSeleccionado(entrenamientoSemana);
                                          }}
                                          style={({ pressed }) => [
                                            styles.accionPrimariaBtn,
                                            styles.accionPrimariaBtnExito,
                                            pressed && { opacity: 0.82 },
                                          ]}
                                        >
                                          <Ionicons
                                            name="analytics-outline"
                                            size={14}
                                            color={noir.mint}
                                          />
                                          <Text style={styles.accionPrimariaTexto}>
                                            Ver lo que hice
                                          </Text>
                                        </Pressable>

                                        {registroSemana &&
                                          onVerResumenRegistro && (
                                            <Pressable
                                              accessibilityRole="button"
                                              onPress={() => {
                                                vibrarBoton();
                                                onClose();
                                                setTimeout(
                                                  () =>
                                                    onVerResumenRegistro(
                                                      registroSemana
                                                    ),
                                                  120
                                                );
                                              }}
                                              style={({ pressed }) => [
                                                styles.accionSecundariaBtn,
                                                pressed && { opacity: 0.8 },
                                              ]}
                                            >
                                              <Ionicons
                                                name="trophy-outline"
                                                size={13.5}
                                                color={noir.platinum}
                                              />
                                              <Text
                                                style={styles.accionSecundariaTexto}
                                              >
                                                Resumen
                                              </Text>
                                            </Pressable>
                                          )}
                                      </>
                                    ) : esEnCurso && onReanudarActiva ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        onPress={() => {
                                          vibrarBoton();
                                          onClose();
                                          setTimeout(
                                            () => onReanudarActiva(),
                                            120
                                          );
                                        }}
                                        style={({ pressed }) => [
                                          styles.accionPrimariaBtn,
                                          styles.accionPrimariaBtnEnCurso,
                                          pressed && { opacity: 0.82 },
                                        ]}
                                      >
                                        <Ionicons
                                          name="play"
                                          size={14}
                                          color={noir.champagne}
                                        />
                                        <Text style={styles.accionPrimariaTexto}>
                                          Reanudar sesión
                                        </Text>
                                      </Pressable>
                                    ) : (
                                      <>
                                        {ultimaSesionPrevia ? (
                                          <Pressable
                                            accessibilityRole="button"
                                            onPress={() => {
                                              vibrarBoton();
                                              setSeleccionado(ultimaSesionPrevia);
                                            }}
                                            style={({ pressed }) => [
                                              styles.accionSecundariaBtn,
                                              pressed && { opacity: 0.8 },
                                            ]}
                                          >
                                            <Ionicons
                                              name="time-outline"
                                              size={13.5}
                                              color={noir.platinum}
                                            />
                                            <Text
                                              style={styles.accionSecundariaTexto}
                                            >
                                              Ver última vez
                                            </Text>
                                          </Pressable>
                                        ) : (
                                          <View />
                                        )}

                                        {registroSemana &&
                                        !registroSemana.completado &&
                                        esHoyRutina &&
                                        onIniciarRutina ? (
                                          <Pressable
                                            accessibilityRole="button"
                                            onPress={() => {
                                              vibrarBoton();
                                              onClose();
                                              setTimeout(
                                                () =>
                                                  onIniciarRutina(registroSemana),
                                                120
                                              );
                                            }}
                                            style={({ pressed }) => [
                                              styles.accionPrimariaBtn,
                                              pressed && { opacity: 0.82 },
                                            ]}
                                          >
                                            <Ionicons
                                              name="play"
                                              size={13.5}
                                              color={noir.info}
                                            />
                                            <Text
                                              style={styles.accionPrimariaTexto}
                                            >
                                              Empezar hoy
                                            </Text>
                                          </Pressable>
                                        ) : fechaSugeridaISO && onIrADia ? (
                                          <Pressable
                                            accessibilityRole="button"
                                            onPress={() => {
                                              const destino =
                                                parseISO(fechaSugeridaISO);
                                              if (!isValid(destino)) return;
                                              vibrarBoton();
                                              onClose();
                                              setTimeout(
                                                () => onIrADia(destino),
                                                100
                                              );
                                            }}
                                            style={({ pressed }) => [
                                              styles.accionSecundariaBtn,
                                              esProxima &&
                                                styles.accionPrimariaBtn,
                                              pressed && { opacity: 0.82 },
                                            ]}
                                          >
                                            <Text
                                              style={
                                                esProxima
                                                  ? styles.accionPrimariaTexto
                                                  : styles.accionSecundariaTexto
                                              }
                                            >
                                              Ir al día
                                            </Text>
                                            <Ionicons
                                              name="arrow-forward"
                                              size={13}
                                              color={
                                                esProxima
                                                  ? noir.info
                                                  : noir.platinum
                                              }
                                            />
                                          </Pressable>
                                        ) : null}
                                      </>
                                    )}
                                  </View>
                                </Animated.View>
                              );
                            })}
                          </View>
                        ) : (
                          /* 3B. PESTAÑA: LO QUE YA HICE CON ESTE PLAN */
                          <View style={styles.listaTarjetas}>
                            <View style={styles.seccionCabeceraFila}>
                              <Text style={styles.seccionKicker}>
                                Sesiones completadas del plan
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => irHistorial(planActivo.id)}
                              >
                                <Text
                                  style={[
                                    styles.seccionSub,
                                    { color: noir.info },
                                  ]}
                                >
                                  Filtrar por fechas →
                                </Text>
                              </Pressable>
                            </View>

                            {entrenamientosDelPlan.length === 0 ? (
                              <View style={styles.estadoVacioCaja}>
                                <Ionicons
                                  name="barbell-outline"
                                  size={26}
                                  color={noir.muted}
                                />
                                <Text style={styles.estadoVacioTitulo}>
                                  Aún no hay sesiones completadas
                                </Text>
                                <Text style={styles.estadoVacioSub}>
                                  En cuanto finalices tu primer entrenamiento de{' '}
                                  {planActivo.nombre}, verás aquí tu registro
                                  cronológico y evolución de cargas.
                                </Text>
                              </View>
                            ) : (
                              entrenamientosDelPlan
                                .slice(0, limite)
                                .map((item, idx) => (
                                  <FilaEntrenamiento
                                    key={item.id}
                                    item={item}
                                    referenciaISO={actividad.fechaHoy}
                                    indice={idx}
                                    onPress={() => setSeleccionado(item)}
                                  />
                                ))
                            )}

                            {entrenamientosDelPlan.length > limite && (
                              <Pressable
                                accessibilityRole="button"
                                style={styles.accionSecundariaBtn}
                                onPress={() => {
                                  vibrarBoton();
                                  setLimite(limite + 30);
                                }}
                              >
                                <Text style={styles.accionSecundariaTexto}>
                                  Mostrar más sesiones
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        )}
                      </>
                    )}
                  </>
                )}

                {/* ═══════════════════════════════════════════════════════════
                    VISTAS SECUNDARIAS: SEMANA / PENDIENTES / HISTORIAL / DÍA
                   ═══════════════════════════════════════════════════════════ */}
                {vista.tipo === 'semana' && (
                  <View style={styles.listaTarjetas}>
                    <Text style={styles.seccionKicker}>
                      {actividad.diasSemana} de 7 días entrenados esta semana
                    </Text>
                    {actividad.dias.map((d) => {
                      const hecho = actividad.fechas.has(d);
                      const futuro = d > actividad.fechaHoy;
                      const sesionesDia = actividad.entrenamientos.filter(
                        (e) => e.fecha === d
                      ).length;
                      return (
                        <Pressable
                          key={d}
                          accessibilityRole="button"
                          disabled={futuro}
                          style={({ pressed }) => [
                            styles.filaDiaSemana,
                            hecho && {
                              borderColor: 'rgba(63, 242, 176, 0.3)',
                              backgroundColor: 'rgba(14, 24, 21, 0.88)',
                            },
                            futuro && { opacity: 0.5 },
                            pressed && { opacity: 0.8 },
                          ]}
                          onPress={() => {
                            vibrarBoton();
                            setVista({ tipo: 'dia', fecha: d });
                            setPeriodo('todos');
                            setPlanFiltro('todos');
                          }}
                        >
                          <Ionicons
                            name={hecho ? 'checkmark-circle' : 'ellipse-outline'}
                            color={hecho ? noir.mint : noir.muted2}
                            size={19}
                          />
                          <Text style={[styles.sesionNombre, styles.flex]}>
                            {fechaVisible(d)}
                          </Text>
                          <Text style={styles.sesionMeta}>
                            {futuro
                              ? 'Próximo'
                              : `${sesionesDia} ${sesionesDia === 1 ? 'sesión' : 'sesiones'}`}
                          </Text>
                          {!futuro && (
                            <Ionicons
                              name="chevron-forward"
                              color={noir.muted}
                              size={16}
                            />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {vista.tipo === 'pendientes' && (
                  <View style={styles.listaTarjetas}>
                    <Text style={styles.heroNombrePlan}>
                      {planActivo ? planActivo.nombre : 'Sin plan activo'}
                    </Text>
                    {planActivo && actividad.pendientes.length === 0 && (
                      <View style={styles.detalleResumenCard}>
                        <Text style={styles.detalleFechaTexto}>
                          ✓ SEMANA AL DÍA
                        </Text>
                        <Text style={styles.detalleNotaTexto}>
                          No quedan días sugeridos pendientes en esta semana.
                        </Text>
                      </View>
                    )}
                    {actividad.pendientes.map((d) => (
                      <View key={d} style={styles.rutinaCard}>
                        <Text style={styles.rutinaNombre}>
                          {fechaVisible(d)}
                        </Text>
                        <Text style={styles.sesionMeta}>
                          {datos?.rutinasPlan
                            .filter(
                              (r) => r.dia_sugerido === actividad.dias.indexOf(d)
                            )
                            .map((r) => r.nombre)
                            .join(' · ')}
                        </Text>
                      </View>
                    ))}
                    {actividad.omitidos.length > 0 && (
                      <View style={styles.avisoBanner}>
                        <Ionicons
                          name="alert-circle-outline"
                          size={16}
                          color={noir.champagne}
                        />
                        <Text style={styles.avisoTexto}>
                          Días sugeridos anteriores sin sesión:{' '}
                          {actividad.omitidos.map(fechaCortaVisible).join(' · ')}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {mostrarListaGenerica && (
                  <>
                    {vista.tipo === 'historial' && (
                      <View style={{ gap: 10 }}>
                        <Text style={styles.sesionMeta}>
                          {actividad.entrenamientos.length} sesiones completadas ·{' '}
                          {actividad.fechas.size} días entrenados en total
                        </Text>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.chipsScroll}
                        >
                          {(['todos', 'semana', 'mes', 'rango'] as const).map(
                            (p) => (
                              <Pressable
                                key={p}
                                accessibilityRole="button"
                                style={[
                                  styles.filtroChip,
                                  periodo === p && styles.filtroChipActivo,
                                ]}
                                onPress={() => {
                                  vibrarBoton();
                                  setPeriodo(p);
                                  setLimite(30);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.filtroChipTexto,
                                    periodo === p && styles.filtroChipTextoActivo,
                                  ]}
                                >
                                  {
                                    {
                                      todos: 'Todo',
                                      semana: 'Esta semana',
                                      mes: '30 días',
                                      rango: 'Rango',
                                    }[p]
                                  }
                                </Text>
                              </Pressable>
                            )
                          )}
                        </ScrollView>

                        {periodo === 'rango' && (
                          <View style={styles.rangoFila}>
                            <TextInput
                              accessibilityLabel="Fecha desde"
                              value={desde}
                              onChangeText={setDesde}
                              placeholder="AAAA-MM-DD"
                              placeholderTextColor={noir.muted2}
                              style={styles.entradaFecha}
                            />
                            <Text style={styles.sesionMeta}>a</Text>
                            <TextInput
                              accessibilityLabel="Fecha hasta"
                              value={hasta}
                              onChangeText={setHasta}
                              placeholder="AAAA-MM-DD"
                              placeholderTextColor={noir.muted2}
                              style={styles.entradaFecha}
                            />
                          </View>
                        )}

                        {periodo === 'rango' && !rangoValido && (
                          <View style={styles.avisoBanner}>
                            <Ionicons
                              name="warning-outline"
                              size={15}
                              color={noir.champagne}
                            />
                            <Text style={styles.avisoTexto}>
                              Introduce fechas válidas en formato AAAA-MM-DD.
                            </Text>
                          </View>
                        )}

                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.chipsScroll}
                        >
                          {[
                            ['todos', 'Todos los planes'],
                            ['sin_plan', 'Sin plan'],
                            ...planes,
                          ].map(([id, nombre]) => (
                            <Pressable
                              key={id}
                              accessibilityRole="button"
                              style={[
                                styles.filtroChip,
                                planFiltro === id && styles.filtroChipActivo,
                              ]}
                              onPress={() => {
                                vibrarBoton();
                                setPlanFiltro(id);
                                setLimite(30);
                              }}
                            >
                              <Text
                                style={[
                                  styles.filtroChipTexto,
                                  planFiltro === id &&
                                    styles.filtroChipTextoActivo,
                                ]}
                              >
                                {nombre}
                              </Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                      </View>
                    )}

                    <View style={styles.seccionCabeceraFila}>
                      <Text style={styles.seccionKicker}>
                        {vista.tipo === 'dia' && vista.fecha
                          ? fechaVisible(vista.fecha)
                          : 'Entrenamientos realizados'}
                      </Text>
                      <Text style={styles.seccionSub}>
                        {listaFiltrada.length}{' '}
                        {listaFiltrada.length === 1 ? 'sesión' : 'sesiones'}
                      </Text>
                    </View>

                    <View style={styles.listaTarjetas}>
                      {listaFiltrada.slice(0, limite).map((item, idx) => (
                        <FilaEntrenamiento
                          key={item.id}
                          item={item}
                          referenciaISO={actividad.fechaHoy}
                          indice={idx}
                          onPress={() => setSeleccionado(item)}
                        />
                      ))}
                    </View>

                    {listaFiltrada.length > limite && (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.accionSecundariaBtn}
                        onPress={() => {
                          vibrarBoton();
                          setLimite(limite + 30);
                        }}
                      >
                        <Text style={styles.accionSecundariaTexto}>
                          Mostrar más
                        </Text>
                      </Pressable>
                    )}

                    {!listaFiltrada.length && disponible && (
                      <View style={styles.estadoVacioCaja}>
                        <Ionicons
                          name="search-outline"
                          size={24}
                          color={noir.muted}
                        />
                        <Text style={styles.estadoVacioTitulo}>
                          Sin entrenamientos en este filtro
                        </Text>
                        <Text style={styles.estadoVacioSub}>
                          Prueba cambiando el rango de fechas o seleccionando otro
                          plan.
                        </Text>
                      </View>
                    )}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
