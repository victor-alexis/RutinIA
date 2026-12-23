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

const TITULO_VISTA: Record<VistaActividad['tipo'], string> = {
  semana: 'Actividad semanal',
  pendientes: 'Días por entrenar',
  historial: 'Historial',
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

function fechaCortaDia(fecha: string): string {
  const d = parseISO(fecha);
  return isValid(d) ? capitalizar(format(d, 'EEE d', { locale: es })).replace('.', '') : fecha;
}

function fechaCortaMes(fecha: string): string {
  const d = parseISO(fecha);
  return isValid(d) ? capitalizar(format(d, 'EEE d MMM', { locale: es })).replace('.', '') : fecha;
}

function nombreCortoEjercicio(nombre: string): string {
  const base = nombre.split(',')[0].trim();
  return base.length > 26 ? `${base.slice(0, 25).trim()}…` : base;
}

function formatearDuracion(segundos?: number): string {
  if (!segundos || segundos <= 0) return '';
  const horas = Math.floor(segundos / 3600);
  const min = Math.floor((segundos % 3600) / 60);
  if (horas > 0) return `${horas}h ${min > 0 ? `${min}m` : '00m'}`;
  if (min > 0) return `${min}m`;
  return `${segundos}s`;
}

function colorConAlpha(hex: string | undefined, alphaHex: string, fallback: string): string {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex.trim())) return fallback;
  return `${hex.trim()}${alphaHex}`;
}

type ResumenMarcaEjercicio = {
  nombre: string;
  nombreCorto: string;
  marca: string;
  valorPrimario: number;
  unidad: 'kg' | 'pl' | 'min' | 'reps';
};

function resumirMarcaEjercicio(ejercicio: EjercicioRegistro): ResumenMarcaEjercicio | null {
  if (ejercicio.nombre.startsWith('📌')) return null;
  const info = parsearEjercicioInfo(ejercicio);
  const setsValidos = info.detallesSets.filter((s) => s.estado !== 'no_hecha');
  const hechos = setsValidos.filter((s) => s.completado);
  const fuente = hechos.length > 0 ? hechos : setsValidos;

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
        ? formatearPreviaSplitCardio(splitDestacado) || 'Hecho'
        : 'Hecho';
    return {
      nombre: info.nombreLimpio,
      nombreCorto: nombreCortoEjercicio(info.nombreLimpio),
      marca,
      valorPrimario: tiempoTotal,
      unidad: 'min',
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
    const reps = mejorPlD >= mejorPlI ? repsMejorPlD : repsMejorPlI;
    return {
      nombre: info.nombreLimpio,
      nombreCorto: nombreCortoEjercicio(info.nombreLimpio),
      marca: `${maxPl}pl${reps > 0 ? `×${reps}` : ''}`,
      valorPrimario: maxPl,
      unidad: 'pl',
    };
  }

  if (maxKg > 0) {
    const reps = mejorKgD >= mejorKgI ? repsMejorKgD : repsMejorKgI;
    return {
      nombre: info.nombreLimpio,
      nombreCorto: nombreCortoEjercicio(info.nombreLimpio),
      marca: `${maxKg}kg${reps > 0 ? `×${reps}` : ''}`,
      valorPrimario: maxKg,
      unidad: 'kg',
    };
  }

  if (mejorReps > 0) {
    return {
      nombre: info.nombreLimpio,
      nombreCorto: nombreCortoEjercicio(info.nombreLimpio),
      marca: `${mejorReps} reps`,
      valorPrimario: mejorReps,
      unidad: 'reps',
    };
  }

  return null;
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

  const estilo = useAnimatedStyle(() => ({ opacity: opacidad.value }));

  return <Animated.View style={[styles.pulsoPunto, { backgroundColor: color }, estilo]} />;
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
  const radio = 21;
  const circunferencia = 2 * Math.PI * radio;
  const avance = Math.max(0, Math.min(100, porcentaje));
  const strokeDashoffset = circunferencia - (avance / 100) * circunferencia;

  return (
    <View style={styles.anilloWrap}>
      <Svg width={52} height={52} viewBox="0 0 52 52">
        <Defs>
          <SvgLinearGradient id="gradAnilloPlan" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={noir.info} />
            <Stop offset="100%" stopColor={noir.mint} />
          </SvgLinearGradient>
        </Defs>
        <Circle
          cx="26"
          cy="26"
          r={radio}
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={4.5}
          fill="none"
        />
        {avance > 0 && (
          <Circle
            cx="26"
            cy="26"
            r={radio}
            stroke="url(#gradAnilloPlan)"
            strokeWidth={4.5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circunferencia} ${circunferencia}`}
            strokeDashoffset={strokeDashoffset}
            transform="rotate(-90 26 26)"
          />
        )}
      </Svg>
      <View style={styles.anilloCentro}>
        <Text style={styles.anilloValor}>
          {objetivo > 0 ? `${hechos}/${objetivo}` : `${hechos}`}
        </Text>
      </View>
    </View>
  );
}

function FilaEntrenamiento({
  item,
  referenciaISO,
  mostrarPlan = false,
  indice = 0,
  onPress,
}: {
  item: EntrenamientoCompletado;
  referenciaISO: string;
  mostrarPlan?: boolean;
  indice?: number;
  onPress: () => void;
}) {
  const reducir = useReducedMotion();
  const textoDur = formatearDuracion(item.duracionSegundos);
  const diff = differenceInCalendarDays(parseISO(referenciaISO), parseISO(item.fecha));
  const relativo = diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : '';
  const partesMeta = [
    relativo ? `${relativo} · ${fechaCortaMes(item.fecha)}` : fechaVisible(item.fecha),
    textoDur,
    mostrarPlan ? item.plan_nombre || (item.plan_id ? 'Plan anterior' : '') : '',
  ].filter(Boolean);

  return (
    <Animated.View
      entering={
        reducir ? undefined : FadeInDown.duration(240).delay(Math.min(indice * 40, 200))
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
          pressed && { opacity: 0.82, transform: [{ scale: 0.99 }] },
        ]}
      >
        <View style={styles.sesionPuntoExito} />
        <View style={styles.sesionCuerpo}>
          <Text style={styles.sesionNombre} numberOfLines={1}>
            {item.rutina_nombre || 'Entrenamiento'}
          </Text>
          <Text style={styles.sesionMeta} numberOfLines={1}>
            {partesMeta.join(' · ')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" color={noir.muted2} size={17} />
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
  const diferencia =
    anterior && valorActual > 0 && valorAnterior > 0 ? valorActual - valorAnterior : 0;

  const alternar = async () => {
    vibrarBoton();
    const siguiente = !abierto;
    setAbierto(siguiente);
    if (!siguiente || historial || cargando) return;
    setCargando(true);
    try {
      const sesiones = await obtenerHistorialEjercicio(info.nombreLimpio, registro.id);
      setHistorial(sesiones.filter((s) => s.fecha < registro.fecha).slice(0, 3));
    } catch {
      setHistorial([]);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Animated.View
      entering={
        reducir ? undefined : FadeInDown.duration(220).delay(Math.min(indice * 35, 180))
      }
      style={styles.ejercicioDetalleCard}
    >
      <Pressable
        accessibilityRole="button"
        onPress={alternar}
        style={styles.ejercicioDetalleHeader}
      >
        <View style={styles.flex}>
          <Text style={styles.sesionNombre} numberOfLines={2}>
            {info.nombreLimpio}
          </Text>
          <Text style={styles.sesionMeta}>
            {info.seriesCompletadas}/{info.totalSeries}{' '}
            {info.esCardio ? 'splits' : 'series'}
            {info.esUnilateral ? ' · D/I' : ''}
          </Text>
        </View>
        <View style={styles.ejercicioDetalleDerecha}>
          {!!resumenMarca?.marca && (
            <Text style={styles.ejercicioDetalleMarca}>{resumenMarca.marca}</Text>
          )}
          <Ionicons
            name={abierto ? 'chevron-up' : 'chevron-down'}
            color={noir.muted2}
            size={15}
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
                    {info.esCardio ? 'Split' : 'Serie'} {s.setNum}
                  </Text>
                  <Text style={styles.serieValorTexto}>{textoSerie}</Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.sesionMeta}>
              {info.resumenVisual || 'Sin desglose de series'}
            </Text>
          )}

          {anterior && valorActual > 0 && valorAnterior > 0 && (
            <Text
              style={[
                styles.comparacionLinea,
                diferencia < 0 && { color: noir.champagne },
              ]}
            >
              {diferencia === 0
                ? `= Igual que el ${fechaCortaMes(anterior.fecha)}`
                : `${diferencia > 0 ? '+' : ''}${Number(diferencia.toFixed(1))} ${unidad} vs. ${fechaCortaMes(anterior.fecha)}`}
            </Text>
          )}

          {cargando && <ActivityIndicator color={noir.info} size="small" />}
          {historial && historial.length > 0 && (
            <View style={{ gap: 3, paddingTop: 2 }}>
              {historial.map((s) => {
                const resumenPrevio = s.esCardio
                  ? [
                      s.tiempoTotalMin > 0
                        ? formatearTiempoCardioCompacto(s.tiempoTotalMin)
                        : '',
                      s.distanciaTotalKm > 0
                        ? `${s.distanciaTotalKm.toFixed(2)} km`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : s.mejorPlacas > 0 && s.mejorPeso <= 0
                  ? `${s.mejorPlacas}pl${s.repsMejorPlacas > 0 ? `×${s.repsMejorPlacas}` : ''}`
                  : s.mejorPeso > 0
                  ? `${s.mejorPeso}kg${s.repsMejorPeso > 0 ? `×${s.repsMejorPeso}` : ''}`
                  : `${s.mejorReps} reps`;
                return (
                  <View key={s.id} style={styles.logroFila}>
                    <Text style={styles.sesionMeta}>{fechaCortaMes(s.fecha)}</Text>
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
      </View>
    );
  }
  if (!registro) {
    return (
      <View style={styles.estadoVacioCaja}>
        <Text style={styles.estadoVacioSub}>
          No fue posible recuperar el detalle de esta sesión.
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
  const textoDur = formatearDuracion(nota.duracionSegundos || item.duracionSegundos);
  const lineaMeta = [
    textoDur,
    seriesTotales > 0 ? `${seriesHechas}/${seriesTotales} series` : '',
    `${ejercicios.length} ejercicios`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.listaTarjetas}>
      <View style={styles.detalleResumenCard}>
        <View style={styles.detalleResumenTop}>
          <Text style={styles.detalleFechaTexto}>
            ✓ {fechaVisible(registro.fecha)}
          </Text>
          {onVerResumenRegistro && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                vibrarBoton();
                onVerResumenRegistro(registro);
              }}
              style={({ pressed }) => [
                styles.botonResumenCompacto,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons name="trophy-outline" size={13} color={noir.mint} />
              <Text style={styles.botonResumenCompactoTexto}>Resumen</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.sesionMeta}>{lineaMeta}</Text>
        {!!nota.nota && <Text style={styles.detalleNotaTexto}>{nota.nota}</Text>}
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

type EstadoRutinaPlan = 'completada' | 'en_curso' | 'proxima' | 'pendiente';

type RutinaPlanEvaluada = {
  rutina: Rutina;
  estado: EstadoRutinaPlan;
  fechaSugeridaISO: string | null;
  diaCorto: string;
  entrenamientoSemana: EntrenamientoCompletado | null;
  registroSemana: Registro | null;
  duracionSegundos?: number;
  seriesHechas: number;
  seriesTotales: number;
  totalEjercicios: number;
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
  const [tabPlan, setTabPlan] = useState<'semana' | 'historial'>('semana');
  const [agendandoSemana, setAgendandoSemana] = useState(false);

  const [periodo, setPeriodo] = useState<'todos' | 'semana' | 'mes' | 'rango'>('todos');
  const [planFiltro, setPlanFiltro] = useState('todos');
  const [desde, setDesde] = useState(aISO(subDays(hoy, 30)));
  const [hasta, setHasta] = useState(aISO(hoy));
  const [limite, setLimite] = useState(30);

  const actividad = useMemo(() => calcularActividad(datos, hoy), [datos, hoy]);
  const planActivo = datos?.planActivo || null;
  const colorPlan = planActivo?.color || noir.info;

  const entrenamientosDelPlan = planActivo
    ? actividad.entrenamientos.filter((e) => e.plan_id === planActivo.id)
    : [];

  const entrenamientosPlanEstaSemana = entrenamientosDelPlan.filter((e) =>
    actividad.dias.includes(e.fecha)
  );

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
      const diaCorto = fechaSugeridaISO ? fechaCortaDia(fechaSugeridaISO) : 'Flexible';

      const entrenoSemana =
        actividad.entrenamientos.find(
          (e) =>
            !usadasEntrenoIds.has(e.id) &&
            actividad.dias.includes(e.fecha) &&
            (e.rutina_id === rutina.id ||
              (claveNombre && normalizarClave(e.rutina_nombre) === claveNombre))
        ) || null;
      if (entrenoSemana) usadasEntrenoIds.add(entrenoSemana.id);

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

      let seriesHechas = 0;
      let seriesTotales = 0;
      let totalEjercicios = (rutina.ejercicios_rutina || []).length;
      const logrosDestacados: ResumenMarcaEjercicio[] = [];

      if (registroCoincidente) {
        const ejs = ordenarPorOrdenSesion(
          (registroCoincidente.ejercicios_registro || []).filter(
            (e) => !e.nombre.startsWith('📌')
          )
        );
        totalEjercicios = ejs.length || totalEjercicios;
        for (const ej of ejs) {
          const info = parsearEjercicioInfo(ej);
          seriesHechas += info.seriesCompletadas;
          seriesTotales += info.totalSeries;
          if ((completadaEstaSemana || enCurso) && logrosDestacados.length < 2) {
            const marca = resumirMarcaEjercicio(ej);
            if (marca) logrosDestacados.push(marca);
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
      } else if (
        !proximaAsignada &&
        (!fechaSugeridaISO || fechaSugeridaISO >= actividad.fechaHoy)
      ) {
        estado = 'proxima';
        proximaAsignada = true;
      }

      return {
        rutina,
        estado,
        fechaSugeridaISO,
        diaCorto:
          entrenoSemana?.fecha && entrenoSemana.fecha !== fechaSugeridaISO
            ? fechaCortaDia(entrenoSemana.fecha)
            : diaCorto,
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
        duracionSegundos,
        seriesHechas,
        seriesTotales,
        totalEjercicios,
        logrosDestacados,
      };
    });
  })();

  const objetivoSemanal =
    actividad.diasPlan > 0 ? actividad.diasPlan : datos?.rutinasPlan?.length || 0;
  const completadasSemanaCount =
    rutinasEvaluadas.filter((r) => r.estado === 'completada').length ||
    new Set(entrenamientosPlanEstaSemana.map((e) => e.fecha)).size;
  const progresoSemanaPct =
    objetivoSemanal > 0
      ? Math.min(100, Math.round((completadasSemanaCount / objetivoSemanal) * 100))
      : 0;

  const segundosSemanaPlan = entrenamientosPlanEstaSemana.reduce(
    (acc, e) => acc + (e.duracionSegundos || 0),
    0
  );
  const tiempoSemanaTexto = formatearDuracion(segundosSemanaPlan);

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

  // Filtros para vista Historial completa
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

  const irHistorialGlobal = (filtro = 'todos') => {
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

  const manejarToqueRutina = (item: RutinaPlanEvaluada) => {
    vibrarBoton();
    if (item.estado === 'completada' && item.entrenamientoSemana) {
      setSeleccionado(item.entrenamientoSemana);
      return;
    }
    if (item.estado === 'en_curso' && onReanudarActiva) {
      onClose();
      setTimeout(() => onReanudarActiva(), 110);
      return;
    }
    if (
      item.registroSemana &&
      !item.registroSemana.completado &&
      item.fechaSugeridaISO === actividad.fechaHoy &&
      onIniciarRutina
    ) {
      const reg = item.registroSemana;
      onClose();
      setTimeout(() => onIniciarRutina(reg), 110);
      return;
    }
    if (item.fechaSugeridaISO && onIrADia) {
      const destino = parseISO(item.fechaSugeridaISO);
      if (isValid(destino)) {
        onClose();
        setTimeout(() => onIrADia(destino), 100);
      }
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
              '1A',
              'rgba(92, 200, 255, 0.1)'
            ),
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
          {/* CABECERA LIMPIA */}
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
                size={19}
              />
            </Pressable>

            <Text style={styles.titulo} numberOfLines={1}>
              {seleccionado
                ? seleccionado.rutina_nombre || 'Entrenamiento'
                : TITULO_VISTA[vista.tipo]}
            </Text>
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
                    <Text style={styles.avisoTexto}>
                      Sincronizando historial…
                    </Text>
                  </View>
                )}

                {/* ═══════════════════════════════════════════════════════════
                    VISTA PLAN ACTIVO (MINIMALISTA Y CERO REDUNDANCIA)
                   ═══════════════════════════════════════════════════════════ */}
                {vista.tipo === 'plan' && (
                  <>
                    {!planActivo ? (
                      <View style={styles.estadoVacioCaja}>
                        <Text style={styles.estadoVacioTitulo}>
                          Sin plan activo
                        </Text>
                        <Text style={styles.estadoVacioSub}>
                          Activa un plan en la pestaña Rutinas para seguir tu
                          semana aquí.
                        </Text>
                      </View>
                    ) : (
                      <>
                        {/* 1. HERO COMPACTO */}
                        <Animated.View
                          entering={
                            reducir ? undefined : FadeInDown.duration(260)
                          }
                          style={styles.heroCard}
                        >
                          <LinearGradient
                            colors={[
                              colorConAlpha(
                                colorPlan,
                                '18',
                                'rgba(92, 200, 255, 0.1)'
                              ),
                              'rgba(12, 15, 22, 0)',
                            ]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.heroGradiente}
                          />

                          <View style={styles.heroTopRow}>
                            <View style={styles.heroTitulos}>
                              <Text
                                style={styles.heroNombrePlan}
                                numberOfLines={1}
                              >
                                {planActivo.nombre}
                              </Text>
                              <Text
                                style={styles.heroResumenLinea}
                                numberOfLines={1}
                              >
                                <Text style={styles.heroResumenDestacado}>
                                  {completadasSemanaCount} de {objetivoSemanal}
                                </Text>{' '}
                                esta semana
                                {tiempoSemanaTexto
                                  ? ` · ${tiempoSemanaTexto}`
                                  : ''}
                                {actividad.totalPlan > completadasSemanaCount
                                  ? ` · ${actividad.totalPlan} total`
                                  : ''}
                              </Text>
                            </View>

                            <AnilloProgresoPlan
                              hechos={completadasSemanaCount}
                              objetivo={objetivoSemanal}
                              porcentaje={progresoSemanaPct}
                            />
                          </View>

                          {/* Tira semanal L-D */}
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
                                    esHoyCelda &&
                                      !entrenoPlanDia &&
                                      styles.diaCeldaHoy,
                                    pressed && { opacity: 0.76 },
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
                                  <View style={styles.diaIndicadorWrap}>
                                    {entrenoPlanDia ? (
                                      <Ionicons
                                        name="checkmark"
                                        size={11}
                                        color={noir.mint}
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

                          {/* Línea discreta solo si faltan días por agendar */}
                          {diasSinAgendarCount > 0 && (
                            <View style={styles.agendarLinea}>
                              <Text style={styles.agendarTexto}>
                                {diasSinAgendarCount}{' '}
                                {diasSinAgendarCount === 1
                                  ? 'día pendiente sin agendar'
                                  : 'días pendientes sin agendar'}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                disabled={agendandoSemana}
                                onPress={programarRestoSemana}
                                style={({ pressed }) => [
                                  styles.agendarBtn,
                                  pressed && { opacity: 0.78 },
                                ]}
                              >
                                {agendandoSemana ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={noir.text}
                                  />
                                ) : (
                                  <Text style={styles.agendarBtnTexto}>
                                    Agendar
                                  </Text>
                                )}
                              </Pressable>
                            </View>
                          )}
                        </Animated.View>

                        {/* 2. PESTAÑAS LIMPIAS */}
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
                            <Text
                              style={[
                                styles.segmentoTexto,
                                tabPlan === 'semana' &&
                                  styles.segmentoTextoActivo,
                              ]}
                            >
                              Esta semana
                            </Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              vibrarBoton();
                              setTabPlan('historial');
                            }}
                            style={[
                              styles.segmentoBtn,
                              tabPlan === 'historial' && styles.segmentoBtnActivo,
                            ]}
                          >
                            <Text
                              style={[
                                styles.segmentoTexto,
                                tabPlan === 'historial' &&
                                  styles.segmentoTextoActivo,
                              ]}
                            >
                              Historial ({entrenamientosDelPlan.length})
                            </Text>
                          </Pressable>
                        </View>

                        {/* 3A. RUTINAS DE LA SEMANA (LIMPIAS, TODAS DE UN VISTAZO) */}
                        {tabPlan === 'semana' ? (
                          <View style={styles.listaTarjetas}>
                            {rutinasEvaluadas.map((item, idx) => {
                              const {
                                rutina,
                                estado,
                                fechaSugeridaISO,
                                diaCorto,
                                duracionSegundos,
                                seriesHechas,
                                seriesTotales,
                                totalEjercicios,
                                logrosDestacados,
                              } = item;

                              const esCompletada = estado === 'completada';
                              const esEnCurso = estado === 'en_curso';
                              const esProxima = estado === 'proxima';
                              const esHoyRutina =
                                fechaSugeridaISO === actividad.fechaHoy;

                              const textoDur = formatearDuracion(duracionSegundos);
                              const metaPartes =
                                esCompletada || esEnCurso
                                  ? [
                                      textoDur,
                                      seriesTotales > 0
                                        ? `${seriesHechas}/${seriesTotales} series`
                                        : '',
                                    ].filter(Boolean)
                                  : [
                                      `${totalEjercicios} ${totalEjercicios === 1 ? 'ejercicio' : 'ejercicios'}`,
                                      seriesTotales > 0
                                        ? `${seriesTotales} series`
                                        : '',
                                    ].filter(Boolean);

                              return (
                                <Animated.View
                                  key={rutina.id}
                                  entering={
                                    reducir
                                      ? undefined
                                      : FadeInDown.duration(250).delay(
                                          Math.min(idx * 45, 200)
                                        )
                                  }
                                >
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() => manejarToqueRutina(item)}
                                    style={({ pressed }) => [
                                      styles.rutinaCard,
                                      esCompletada &&
                                        styles.rutinaCardCompletada,
                                      esEnCurso && styles.rutinaCardEnCurso,
                                      esProxima && styles.rutinaCardProxima,
                                      pressed && {
                                        opacity: 0.84,
                                        transform: [{ scale: 0.99 }],
                                      },
                                    ]}
                                  >
                                    <View style={styles.rutinaFilaPrincipal}>
                                      <Text
                                        style={styles.rutinaNombre}
                                        numberOfLines={1}
                                      >
                                        {rutina.nombre}
                                      </Text>

                                      <View style={styles.rutinaDerechaFila}>
                                        {esCompletada ? (
                                          <View
                                            style={[
                                              styles.estadoPill,
                                              styles.estadoPillCompletada,
                                            ]}
                                          >
                                            <Ionicons
                                              name="checkmark"
                                              size={11}
                                              color={noir.mint}
                                            />
                                            <Text
                                              style={[
                                                styles.estadoPillTexto,
                                                { color: noir.mint },
                                              ]}
                                            >
                                              {diaCorto}
                                            </Text>
                                          </View>
                                        ) : esEnCurso ? (
                                          <View
                                            style={[
                                              styles.estadoPill,
                                              styles.estadoPillEnCurso,
                                            ]}
                                          >
                                            <PulsoVivo color={noir.champagne} />
                                            <Text
                                              style={[
                                                styles.estadoPillTexto,
                                                { color: noir.champagne },
                                              ]}
                                            >
                                              En curso
                                            </Text>
                                          </View>
                                        ) : esProxima ? (
                                          <View
                                            style={[
                                              styles.estadoPill,
                                              styles.estadoPillProxima,
                                            ]}
                                          >
                                            {esHoyRutina && (
                                              <PulsoVivo color={noir.info} />
                                            )}
                                            <Text
                                              style={[
                                                styles.estadoPillTexto,
                                                { color: noir.info },
                                              ]}
                                            >
                                              {esHoyRutina
                                                ? 'Hoy'
                                                : `Siguiente · ${diaCorto}`}
                                            </Text>
                                          </View>
                                        ) : (
                                          <Text style={styles.diaPlanoTexto}>
                                            {diaCorto}
                                          </Text>
                                        )}

                                        <Ionicons
                                          name="chevron-forward"
                                          size={16}
                                          color={noir.muted2}
                                        />
                                      </View>
                                    </View>

                                    {metaPartes.length > 0 && (
                                      <Text style={styles.rutinaMetaLinea}>
                                        {metaPartes.join(' · ')}
                                      </Text>
                                    )}

                                    {(esCompletada || esEnCurso) &&
                                      logrosDestacados.length > 0 && (
                                        <Text
                                          style={styles.rutinaLogrosLinea}
                                          numberOfLines={1}
                                        >
                                          {logrosDestacados.map((l, i) => (
                                            <React.Fragment key={l.nombre}>
                                              {i > 0 ? '  ·  ' : ''}
                                              {l.nombreCorto}{' '}
                                              <Text
                                                style={styles.rutinaLogroMarca}
                                              >
                                                {l.marca}
                                              </Text>
                                            </React.Fragment>
                                          ))}
                                        </Text>
                                      )}
                                  </Pressable>
                                </Animated.View>
                              );
                            })}
                          </View>
                        ) : (
                          /* 3B. HISTORIAL DEL PLAN */
                          <View style={styles.listaTarjetas}>
                            {entrenamientosDelPlan.length > 4 && (
                              <View style={styles.seccionCabeceraFila}>
                                <Text style={styles.seccionKicker}>
                                  Sesiones completadas
                                </Text>
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => irHistorialGlobal(planActivo.id)}
                                >
                                  <Text style={styles.seccionLink}>
                                    Filtrar fechas
                                  </Text>
                                </Pressable>
                              </View>
                            )}

                            {entrenamientosDelPlan.length === 0 ? (
                              <View style={styles.estadoVacioCaja}>
                                <Text style={styles.estadoVacioSub}>
                                  Aún no hay entrenamientos finalizados en este
                                  plan.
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
                                style={styles.botonMas}
                                onPress={() => {
                                  vibrarBoton();
                                  setLimite(limite + 30);
                                }}
                              >
                                <Text style={styles.botonMasTexto}>
                                  Mostrar más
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
                              borderColor: 'rgba(63, 242, 176, 0.25)',
                            },
                            futuro && { opacity: 0.45 },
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
                            size={18}
                          />
                          <Text style={[styles.sesionNombre, styles.flex]}>
                            {fechaVisible(d)}
                          </Text>
                          <Text style={styles.sesionMeta}>
                            {futuro ? '' : `${sesionesDia}`}
                          </Text>
                          {!futuro && (
                            <Ionicons
                              name="chevron-forward"
                              color={noir.muted2}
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
                    {planActivo && actividad.pendientes.length === 0 && (
                      <View style={styles.detalleResumenCard}>
                        <Text style={styles.detalleFechaTexto}>
                          ✓ No quedan sesiones pendientes esta semana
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
                  </View>
                )}

                {mostrarListaGenerica && (
                  <>
                    {vista.tipo === 'historial' && (
                      <View style={{ gap: 8 }}>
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

                        {planes.length > 1 && (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipsScroll}
                          >
                            {[
                              ['todos', 'Todos'],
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
                        )}
                      </View>
                    )}

                    <View style={styles.listaTarjetas}>
                      {listaFiltrada.slice(0, limite).map((item, idx) => (
                        <FilaEntrenamiento
                          key={item.id}
                          item={item}
                          referenciaISO={actividad.fechaHoy}
                          mostrarPlan={planFiltro === 'todos'}
                          indice={idx}
                          onPress={() => setSeleccionado(item)}
                        />
                      ))}
                    </View>

                    {listaFiltrada.length > limite && (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.botonMas}
                        onPress={() => {
                          vibrarBoton();
                          setLimite(limite + 30);
                        }}
                      >
                        <Text style={styles.botonMasTexto}>Mostrar más</Text>
                      </Pressable>
                    )}

                    {!listaFiltrada.length && disponible && (
                      <View style={styles.estadoVacioCaja}>
                        <Text style={styles.estadoVacioSub}>
                          Sin entrenamientos en este periodo.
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
