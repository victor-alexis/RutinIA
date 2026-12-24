import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { Ionicons } from '@expo/vector-icons';
import { format, isSameDay, parseISO, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { fuentes, fuentesEditorial, noir } from '../../constantes/colores';
import DiaDetalleModal from '../../componentes/semana/DiaDetalleModal';
import EjecutarEntrenamientoModal from '../../componentes/entrenamiento/EjecutarEntrenamientoModal';
import FondoPantalla from '../../componentes/comunes/FondoPantalla';
import TarjetaDiaPrincipal from '../../componentes/semana/TarjetaDiaPrincipal';
import PanelInteligenteHoy from '../../componentes/semana/PanelInteligenteHoy';
import DetalleActividadModal from '../../componentes/semana/DetalleActividadModal';
import type { VistaActividad } from '../../utilidades/actividad';
import EncabezadoEditorial from '../../componentes/comunes/EncabezadoEditorial';
import CarruselSemana3D from '../../componentes/semana/CarruselSemana3D';
import { BotonMetalLiquido } from '../../componentes/efectos/BotonMetalLiquido';
import {
  registrosDeRango,
  resumenEntrenamientosDeRango,
  obtenerHistorialEjercicio,
} from '../../servicios/registros';
import { DatosActividad, obtenerDatosActividad } from '../../servicios/resumenActividad';
import {
  obtenerCuentaActiva,
  subscribirCambioCuenta,
} from '../../servicios/cuentas';
import { aISO, diasDeSemana } from '../../utilidades/fechas';
import { ordenarPorOrdenSesion } from '../../utilidades/reordenar';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import {
  calcularSugerenciaSobrecarga,
  type SugerenciaSobrecarga,
} from '../../utilidades/sugerenciasProgreso';
import { seguro } from '../../utilidades/errores';
import {
  construirSaludoDinamico,
  TonoSaludo,
} from '../../utilidades/saludo';
import {
  EjercicioRegistro,
  Registro,
  ResumenEntrenamientoSaludo,
} from '../../tipos';
import {
  SesionActivaInfo,
  obtenerSesionActivaInfo,
  obtenerBorradorSesion,
  subscribirSesionActiva,
} from '../../utilidades/sesionActiva';
import { subscribirCambioDatos } from '../../utilidades/sincronizacion';
import { useLayout } from '../../hooks/useLayout';
import { obtenerNamespaceDatos } from '../../utilidades/almacenamientoLocal';

const DIAS_HISTORIAL_SALUDO = 120;

// Reduce el tamaño según el ancho disponible. Los nombres muy largos pueden
// ocupar varias líneas para conservar su contenido y la legibilidad.
function tamanoSaludo(texto: string, ancho: number, maximo: number): number {
  if (!ancho) return maximo;
  const unidades = Array.from(texto).reduce((total, letra) => {
    if (/\s/u.test(letra)) return total + 0.3;
    if (/[MW@]/u.test(letra) || (letra.codePointAt(0) ?? 0) > 0xffff) return total + 1;
    return total + (/[ilI.,'!]/u.test(letra) ? 0.32 : 0.62);
  }, 0);
  return Math.max(18, Math.min(maximo, Math.floor((ancho * 0.96) / Math.max(unidades, 1))));
}

const TONOS_SALUDO: Record<TonoSaludo, { punto: string; texto: string }> = {
  activo: { punto: noir.info, texto: noir.info },
  exito: { punto: noir.mint, texto: noir.mint },
  entreno: { punto: noir.champagne, texto: noir.champagne },
  calma: { punto: noir.lavender, texto: noir.muted },
  info: { punto: noir.pearl, texto: noir.muted },
};

function ContenedorInicio({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={styles.contenedor} contentContainerStyle={styles.contenidoDesplazable} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

export default function Semana() {
  const {
    gutter,
    contentMaxWidth,
    isLandscape,
    isCompact,
    width,
    height,
    tabBarHeight,
  } = useLayout();
  const espacioReducido = isLandscape || height < 740;
  const densidadMovil = width < 500 && height < 860;
  const tabBottomPadding = tabBarHeight + 8;
  const isFocused = useIsFocused();
  const { reanudarSesion } = useLocalSearchParams<{ reanudarSesion?: string }>();
  const solicitudReanudada = useRef<string | null>(null);
  const [ref, setRef] = useState(new Date());
  const [diaActivo, setDiaActivo] = useState(new Date());
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [datosActividad, setDatosActividad] = useState<DatosActividad | null>(null);
  const [vistaActividad, setVistaActividad] = useState<VistaActividad | null>(null);
  const [rangoCargado, setRangoCargado] = useState('');
  const solicitudSemana = useRef(0);
  const solicitudActividad = useRef(0);
  const namespaceActividad = useRef(obtenerNamespaceDatos());
  const fechaActividad = useRef(aISO(new Date()));
  const [modalVisible, setModalVisible] = useState(false);
  const [estadoSugerencias, setEstadoSugerencias] = useState<{
    clave: string;
    items: SugerenciaSobrecarga[];
  }>({ clave: '', items: [] });

  // Saludo editorial dinámico basado en la cuenta y las métricas recientes.
  const [nombreCuenta, setNombreCuenta] = useState('');
  const [anchoSaludo, setAnchoSaludo] = useState(0);
  const [resumenSaludo, setResumenSaludo] = useState<
    ResumenEntrenamientoSaludo[] | null
  >(null);
  const [ahoraSaludo, setAhoraSaludo] = useState(() => new Date());

  // Modal para ejecutar / registrar entrenamiento del día
  const [registroEjecutar, setRegistroEjecutar] = useState<Registro | null>(null);
  const [modalEjecutarVisible, setModalEjecutarVisible] = useState(false);

  // Partida en curso / Entrenamiento activo
  const [sesionActivaInfo, setSesionActivaInfo] = useState<SesionActivaInfo | null>(null);
  const prevSesionIdRef = useRef<string | null>(null);
  const [modoReanudar, setModoReanudar] = useState(false);
  const [modoResumenModal, setModoResumenModal] = useState(false);

  // La cabecera editorial compartida con la Biblioteca de Notas.
  const dias = useMemo(() => diasDeSemana(ref), [ref]);
  const inicioSemanaISO = useMemo(() => aISO(dias[0]), [dias]);
  const finSemanaISO = useMemo(() => aISO(dias[6]), [dias]);

  // Nombre de la cuenta activa para el saludo personalizado.
  useEffect(() => {
    const cargarNombreCuenta = () => {
      obtenerCuentaActiva()
        .then((cuenta) => setNombreCuenta(cuenta.nombre))
        .catch(() => {
          // El saludo sigue funcionando sin nombre.
        });
    };

    cargarNombreCuenta();
    return subscribirCambioCuenta(cargarNombreCuenta);
  }, []);

  // Mantener el saludo sincronizado con la hora del día sin recargar datos.
  useEffect(() => {
    const intervalo = setInterval(() => setAhoraSaludo(new Date()), 60_000);
    return () => clearInterval(intervalo);
  }, []);

  const cargarResumenSaludo = useCallback(() => {
    return seguro(async () => {
      const referencia = new Date();
      const desde = aISO(subDays(referencia, DIAS_HISTORIAL_SALUDO));
      const hasta = aISO(referencia);
      const resumen = await resumenEntrenamientosDeRango(desde, hasta);
      setResumenSaludo(resumen);
    });
  }, []);

  const cargar = useCallback(() => {
    cargarResumenSaludo();
    const solicitud = ++solicitudSemana.current;
    const namespace = obtenerNamespaceDatos();
    return seguro(async () => {
      const datos = await registrosDeRango(inicioSemanaISO, finSemanaISO);
      if (solicitud !== solicitudSemana.current || namespace !== obtenerNamespaceDatos()) return;
      setRegistros(datos);
      setRangoCargado(`${namespace}|${inicioSemanaISO}_${finSemanaISO}`);
    });
  }, [inicioSemanaISO, finSemanaISO, cargarResumenSaludo]);

  const cargarActividad = useCallback(() => {
    const solicitud = ++solicitudActividad.current;
    const namespace = obtenerNamespaceDatos();
    if (namespaceActividad.current !== namespace) {
      namespaceActividad.current = namespace;
      setDatosActividad(null);
    }
    return seguro(async () => {
      const datos = await obtenerDatosActividad();
      if (solicitud !== solicitudActividad.current || namespace !== obtenerNamespaceDatos()) return;
      setDatosActividad(datos);
    });
  }, []);

  useEffect(() => {
    const fecha = aISO(ahoraSaludo);
    if (fecha !== fechaActividad.current) {
      fechaActividad.current = fecha;
      cargarActividad();
    }
  }, [ahoraSaludo, cargarActividad]);

  // Suscripción reactiva global: actualiza el estado de inmediato (0 ms) cuando
  // inicia, avanza o termina una sesión, y solo recarga Supabase cuando cambia la
  // identidad de la sesión activa (evita queries en cada pulsación de tecla).
  useEffect(() => {
    const unsubSesion = subscribirSesionActiva((active) => {
      const idActual = active?.registroId ?? null;
      const cambioSesion = idActual !== prevSesionIdRef.current;
      prevSesionIdRef.current = idActual;
      setSesionActivaInfo(active);
      if (cambioSesion) {
        cargar();
      }
    });

    const unsubDatos = subscribirCambioDatos(() => {
      cargar();
      cargarActividad();
      seguro(async () => {
        const active = await obtenerSesionActivaInfo();
        prevSesionIdRef.current = active?.registroId ?? null;
        setSesionActivaInfo(active);
      });
    });

    return () => {
      unsubSesion();
      unsubDatos();
    };
  }, [cargar, cargarActividad]);

  useFocusEffect(
    useCallback(() => {
      setAhoraSaludo(new Date());
      cargar();
      seguro(async () => {
        const active = await obtenerSesionActivaInfo();
        setSesionActivaInfo(active);
      });
    }, [cargar])
  );

  useFocusEffect(useCallback(() => {
    cargarActividad();
  }, [cargarActividad]));

  const reanudarPartidaEnCurso = useCallback(async () => {
    if (!sesionActivaInfo) return;
    const targetSesion = sesionActivaInfo;
    setModoReanudar(true);

    try {
      // Buscar primero en los registros ya cargados en memoria para apertura instantánea (0 ms)
      let reg = registros.find((r) => r.id === targetSesion.registroId) || null;

      if (!reg) {
        const regs = await registrosDeRango(targetSesion.fechaISO, targetSesion.fechaISO).catch(() => []);
        reg = regs.find((r) => r.id === targetSesion.registroId) || null;
      }

      // Fallback: reconstruir registro a partir del borrador persistente en almacenamiento
      if (!reg) {
        const borrador = await obtenerBorradorSesion(targetSesion.registroId);
        if (borrador) {
          reg = {
            id: targetSesion.registroId,
            fecha: targetSesion.fechaISO,
            rutina_id: null,
            completado: false,
            notas: borrador.notasSesion || null,
            rutinas: { nombre: targetSesion.nombreRutina },
            ejercicios_registro: (borrador.ejerciciosState || []).map((ej) => ({
              id: ej.id,
              registro_id: targetSesion.registroId,
              nombre: ej.nombre,
              series: ej.series.length,
              repeticiones: null,
              peso: null,
              completado: ej.series.every((s) => s.completado),
            })),
          };
        }
      }

      if (reg) {
        // Navegamos al día correcto y abrimos el modal de ejecución
        const fechaObj = parseISO(targetSesion.fechaISO);
        setDiaActivo(fechaObj);
        setRef(fechaObj);
        setRegistroEjecutar(reg);
        setModalEjecutarVisible(true);
      } else {
        console.warn('[Rutinia] No se encontró el registro para reanudar:', targetSesion.registroId);
        setModoReanudar(false);
        setSesionActivaInfo(null);
      }
    } catch (err) {
      console.warn('[Rutinia] Error al reanudar entrenamiento:', err);
      setModoReanudar(false);
      setSesionActivaInfo(null);
    }
  }, [sesionActivaInfo, registros]);

  useEffect(() => {
    if (!reanudarSesion) {
      solicitudReanudada.current = null;
      return;
    }
    if (!isFocused || solicitudReanudada.current === reanudarSesion) return;
    let cancelado = false;
    obtenerSesionActivaInfo().then((activa) => {
      if (cancelado) return;
      if (activa?.registroId !== reanudarSesion) {
        router.setParams({ reanudarSesion: undefined });
      } else if (sesionActivaInfo?.registroId !== reanudarSesion) {
        setSesionActivaInfo(activa);
      } else {
        solicitudReanudada.current = reanudarSesion;
        router.setParams({ reanudarSesion: undefined });
        reanudarPartidaEnCurso();
      }
    });
    return () => { cancelado = true; };
  }, [isFocused, reanudarSesion, sesionActivaInfo, reanudarPartidaEnCurso]);

  // Registros del Día Activo
  const semanaLista = rangoCargado === `${obtenerNamespaceDatos()}|${inicioSemanaISO}_${finSemanaISO}`;
  const registrosSemana = semanaLista ? registros : [];
  const registrosDelDia = registrosSemana.filter((r) => r.fecha === aISO(diaActivo));
  const todosEjercicios: EjercicioRegistro[] = registrosDelDia.flatMap((r) => r.ejercicios_registro || []);

  // 1. NOTAS DEL DÍA
  const notasDelDia = todosEjercicios.filter((e) => e.nombre.startsWith('📌'));

  // 2. RUTINAS DEL DÍA (Registros que vienen con un rutina_id / rutinas.nombre)
  const registrosConRutina = registrosDelDia.filter((r) => Boolean(r.rutina_id || r.rutinas?.nombre));

  // 3. EJERCICIOS EXTRAS / SUELTOS DEL DÍA (Registros sin rutina asignada)
  const registrosExtraSueltos = registrosDelDia.filter((r) => !r.rutina_id && !r.rutinas?.nombre);
  const ejerciciosExtras = ordenarPorOrdenSesion(
    registrosExtraSueltos
      .flatMap((r) => r.ejercicios_registro || [])
      .filter((e) => !e.nombre.startsWith('📌'))
  );

  // Sugerencias de sobrecarga progresiva (máx. 2 ejercicios pendientes, hoy o futuro)
  const rutinaPendientePrincipal =
    registrosConRutina.find((r) => !r.completado) || null;
  const esDiaActualOFuturo = aISO(diaActivo) >= aISO(ahoraSaludo);
  const candidatosSugerencia = (() => {
    if (!esDiaActualOFuturo || !rutinaPendientePrincipal) return [];
    const puros = ordenarPorOrdenSesion(
      (rutinaPendientePrincipal.ejercicios_registro || []).filter(
        (e) => !e.nombre.startsWith('📌')
      )
    );
    const noCompletados = puros.filter((e) => !e.completado);
    const fuente = noCompletados.length > 0 ? noCompletados : puros;
    const vistos = new Set<string>();
    const nombres: string[] = [];
    for (const ej of fuente) {
      const limpio = parsearEjercicioInfo(ej).nombreLimpio.trim();
      const key = limpio.toLowerCase();
      if (!limpio || vistos.has(key)) continue;
      vistos.add(key);
      nombres.push(limpio);
      if (nombres.length >= 2) break;
    }
    return nombres;
  })();

  const registroPendienteId = rutinaPendientePrincipal?.id || '';
  const nombresSugerenciaClave = candidatosSugerencia.join('|');
  const claveSugerencias =
    registroPendienteId && nombresSugerenciaClave
      ? `${registroPendienteId}|${nombresSugerenciaClave}`
      : '';

  useEffect(() => {
    if (!claveSugerencias || !registroPendienteId || !nombresSugerenciaClave) return;
    let cancelado = false;
    const nombres = nombresSugerenciaClave.split('|').filter(Boolean);
    void (async () => {
      try {
        const resultados = await Promise.all(
          nombres.map(async (nombre) => {
            try {
              const sesiones = await obtenerHistorialEjercicio(nombre, registroPendienteId);
              if (sesiones.length === 0) return null;
              return calcularSugerenciaSobrecarga(sesiones[0], nombre);
            } catch {
              return null;
            }
          })
        );
        if (cancelado) return;
        setEstadoSugerencias({
          clave: claveSugerencias,
          items: resultados.filter((s): s is SugerenciaSobrecarga => Boolean(s)),
        });
      } catch {
        if (!cancelado) {
          setEstadoSugerencias({ clave: claveSugerencias, items: [] });
        }
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [claveSugerencias, registroPendienteId, nombresSugerenciaClave]);

  const sugerenciasVisibles =
    claveSugerencias && estadoSugerencias.clave === claveSugerencias
      ? estadoSugerencias.items
      : [];

  // Métricas compactas de cabecera (misma lógica que saludo.ts, sin duplicar racha)
  const { rachaCabecera, sesionesSemanaCabecera } = useMemo(() => {
    const lista = resumenSaludo ?? [];
    const hoy = new Date(ahoraSaludo.getFullYear(), ahoraSaludo.getMonth(), ahoraSaludo.getDate());
    const hoyISO = aISO(hoy);
    const fechasSemana = diasDeSemana(hoy).map(aISO);
    const fechasCompletadas = new Set(lista.filter((r) => r.completado).map((r) => r.fecha));
    const sesionesSemana = lista.filter(
      (r) => r.completado && r.fecha <= hoyISO && fechasSemana.includes(r.fecha)
    ).length;
    const hayCompletadoHoy = lista.some((r) => r.fecha === hoyISO && r.completado);
    let racha = 0;
    let cursor = hayCompletadoHoy ? hoy : subDays(hoy, 1);
    while (racha < 366 && fechasCompletadas.has(aISO(cursor))) {
      racha += 1;
      cursor = subDays(cursor, 1);
    }
    return { rachaCabecera: racha, sesionesSemanaCabecera: sesionesSemana };
  }, [resumenSaludo, ahoraSaludo]);

  const primerNombre = nombreCuenta.trim().split(/\s+/)[0] || '';
  const esHoySeleccionado = isSameDay(diaActivo, ahoraSaludo);

  const saludo = (() => {
      if (!esHoySeleccionado) {
        const cantidad = registrosDelDia.filter((r) => r.rutina_id || r.rutina_nombre || r.rutinas?.nombre).length;
        const completadas = registrosDelDia.filter((r) => r.completado && (r.rutina_id || r.rutina_nombre || r.rutinas?.nombre)).length;
        return {
          eyebrow: format(diaActivo, "EEEE d 'de' MMMM", { locale: es }).toUpperCase(),
          titulo: diaActivo < ahoraSaludo ? 'Resumen del día' : 'Plan del día',
          detalle: !semanaLista ? 'Cargando…'
            : cantidad ? `${cantidad} ${cantidad === 1 ? 'entreno' : 'entrenos'} · ${completadas} listos`
              : 'Sin entrenamientos programados',
          tono: 'info' as TonoSaludo,
        };
      }
      return construirSaludoDinamico({
        nombre: primerNombre,
        registros: resumenSaludo ?? [],
        sesionActiva: sesionActivaInfo
          ? {
              nombreRutina: sesionActivaInfo.nombreRutina,
              seriesCompletadas: sesionActivaInfo.seriesCompletadas,
              totalSeries: sesionActivaInfo.totalSeries,
            }
          : null,
        ahora: ahoraSaludo,
        metricasListas: resumenSaludo !== null,
      });
    })();
  const estiloTono = TONOS_SALUDO[saludo.tono];
  const fuenteSaludo = tamanoSaludo(saludo.titulo, anchoSaludo, isLandscape ? 23 : isCompact ? 26 : 29);
  const eyebrowMuestraRacha = /RACHA/i.test(saludo.eyebrow);

  const abrirEjecutarRutina = (r: Registro) => {
    setRegistroEjecutar(r);
    setModoReanudar(false);
    setModoResumenModal(false);
    setModalEjecutarVisible(true);
  };

  const abrirVerResumenRutina = (r: Registro) => {
    setRegistroEjecutar(r);
    setModoReanudar(false);
    setModoResumenModal(true);
    setModalEjecutarVisible(true);
  };

  // Determinar acento según las actividades del día seleccionado (vacio, pendiente, completado)
  let acento: 'vacio' | 'pendiente' | 'completado' = 'vacio';
  if (registrosDelDia.length > 0) {
    const hayEjercicios = todosEjercicios.length > 0;
    const todosCompletados =
      registrosDelDia.every((r) => r.completado) &&
      (!hayEjercicios || todosEjercicios.every((e) => e.completado));
    acento = todosCompletados ? 'completado' : 'pendiente';
  }

  return (
    <FondoPantalla acento={acento}>
      <Head>
        <title>RutinIA</title>
      </Head>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {/* CONTENIDO PRINCIPAL */}
        <ContenedorInicio>
        <View
          style={{
            flexGrow: 1,
            flexShrink: 0,
            width: '100%',
            maxWidth: contentMaxWidth,
            alignSelf: 'center',
            paddingHorizontal: gutter,
            paddingBottom: tabBottomPadding,
          }}
        >
          {/* CABECERA EDITORIAL COMPARTIDA: MARCA + AVATAR */}
          <EncabezadoEditorial
            title="RutinIA"
            mostrarLogo
            style={{
              paddingTop: isLandscape ? 2 : 4,
              marginBottom: espacioReducido || densidadMovil ? 6 : 10,
            }}
          />

          {/* SALUDO EDITORIAL DINÁMICO: HORA + MÉTRICAS */}
          <View
            onLayout={(evento) => setAnchoSaludo(evento.nativeEvent.layout.width - 2)}
            style={[
              styles.greeting,
              { marginBottom: espacioReducido || densidadMovil ? 8 : 12 },
            ]}
          >
            <View style={styles.eyebrowRow}>
              <View
                style={[
                  styles.eyebrowDot,
                  {
                    backgroundColor: estiloTono.punto,
                    shadowColor: estiloTono.punto,
                  },
                ]}
              />
              <Text style={[styles.eyebrowText, { color: estiloTono.texto }]}>
                {saludo.eyebrow}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.greetingTitle,
                {
                  fontSize: fuenteSaludo,
                  lineHeight: Math.ceil(fuenteSaludo * 1.15),
                },
              ]}
            >
              {saludo.titulo}
            </Text>
            <View style={styles.greetingChipsRow}>
              {esHoySeleccionado && resumenSaludo !== null ? (
                <>
                  {!eyebrowMuestraRacha && rachaCabecera >= 1 && (
                    <View style={styles.greetingChip}>
                      <Text style={styles.greetingChipText}>
                        🔥 {rachaCabecera} {rachaCabecera === 1 ? 'día' : 'días'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.greetingChip}>
                    <Text style={styles.greetingChipText}>
                      {sesionesSemanaCabecera}{' '}
                      {sesionesSemanaCabecera === 1 ? 'sesión' : 'sesiones'} esta semana
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.greetingChip}>
                  <Text style={styles.greetingChipText} numberOfLines={1}>
                    {saludo.detalle}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* CARRUSEL 3D CILÍNDRICO UNIFICADO (ReactICX 3D Carousel + Flechas en extremos) */}
          <View style={styles.carouselWrap}>
            <CarruselSemana3D
              fechaReferencia={ref}
              diaActivo={diaActivo}
              registros={registrosSemana}
              onCambiarDia={setDiaActivo}
              onCambiarSemana={setRef}
            />
          </View>

          <View style={styles.resumenActividad}>
            <PanelInteligenteHoy
              datos={datosActividad}
              fechaSeleccionada={diaActivo}
              sugerencias={sugerenciasVisibles}
              onVerDetalle={setVistaActividad}
            />
          </View>
          {vistaActividad && (
            <DetalleActividadModal
              vistaInicial={vistaActividad}
              datos={datosActividad}
              hoy={diaActivo}
              registrosSemana={registrosSemana}
              sesionActivaInfo={sesionActivaInfo}
              onClose={() => setVistaActividad(null)}
              onIrADia={(fechaDestino) => {
                setDiaActivo(fechaDestino);
                setRef(fechaDestino);
              }}
              onIniciarRutina={abrirEjecutarRutina}
              onReanudarActiva={reanudarPartidaEnCurso}
              onVerResumenRegistro={abrirVerResumenRutina}
            />
          )}

          {/* Actividades y estados del día seleccionado */}
          <TarjetaDiaPrincipal
            alturaCompacta={espacioReducido || densidadMovil}
            cargando={!semanaLista}
            fecha={diaActivo}
            registrosConRutina={registrosConRutina}
            notasDelDia={notasDelDia}
            ejerciciosExtras={ejerciciosExtras}
            sesionActivaInfo={sesionActivaInfo}
            ocultarAccionRutinaPrincipal
            onIniciarRutina={abrirEjecutarRutina}
            onReanudarRutina={(r) => {
              if (sesionActivaInfo && sesionActivaInfo.registroId === r.id) {
                reanudarPartidaEnCurso();
              } else {
                abrirEjecutarRutina(r);
              }
            }}
            onVerResumenRutina={abrirVerResumenRutina}
            onDescartarRutina={async () => {
              setSesionActivaInfo(null);
              cargar();
            }}
          />

          <View style={styles.myDiaWrap}>
            {(() => {
              const rutinaCompletada =
                !rutinaPendientePrincipal
                  ? registrosConRutina.find((r) => r.completado) || null
                  : null;
              let ctaTitulo = '+ Planificar día';
              let ctaOnPress = () => setModalVisible(true);

              if (sesionActivaInfo) {
                ctaTitulo =
                  sesionActivaInfo.totalSeries > 0
                    ? `Reanudar · ${sesionActivaInfo.seriesCompletadas}/${sesionActivaInfo.totalSeries} series`
                    : 'Reanudar sesión';
                ctaOnPress = reanudarPartidaEnCurso;
              } else if (rutinaPendientePrincipal) {
                const nombreRutina =
                  rutinaPendientePrincipal.rutina_nombre ||
                  rutinaPendientePrincipal.rutinas?.nombre ||
                  'rutina';
                ctaTitulo = `Empezar ${nombreRutina}`;
                ctaOnPress = () => abrirEjecutarRutina(rutinaPendientePrincipal);
              } else if (rutinaCompletada) {
                ctaTitulo = 'Ver resumen';
                ctaOnPress = () => abrirVerResumenRutina(rutinaCompletada);
              }

              const altoCta = densidadMovil ? 48 : 54;
              return (
                <View style={styles.ctaRow}>
                  <View style={styles.ctaMain}>
                    <BotonMetalLiquido
                      titulo={ctaTitulo}
                      onPress={ctaOnPress}
                      activo={isFocused && !modalVisible && !modalEjecutarVisible}
                      height={altoCta}
                      borderWidth={4}
                      tamano="lg"
                      style={{ alignSelf: 'stretch' }}
                    />
                  </View>
                  <Pressable
                    onPress={() => setModalVisible(true)}
                    style={({ pressed }) => [
                      styles.ctaManageBtn,
                      { width: altoCta, height: altoCta, borderRadius: altoCta / 2 },
                      pressed && { opacity: 0.78, transform: [{ scale: 0.96 }] },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Gestionar día"
                  >
                    <Ionicons name="ellipsis-horizontal" size={20} color={noir.platinum} />
                  </Pressable>
                </View>
              );
            })()}
          </View>
        </View>
        </ContenedorInicio>

        {/* Modal Detalle del Día (Pantalla Completa) */}
        <DiaDetalleModal
          fecha={diaActivo}
          registros={registrosDelDia}
          visible={modalVisible}
          onClose={async () => {
            setModalVisible(false);
            const active = await obtenerSesionActivaInfo();
            setSesionActivaInfo(active);
            cargar();
          }}
          alCambiar={() => {
            cargar();
          }}
          sesionActivaInfo={sesionActivaInfo}
          onIniciarRutina={abrirEjecutarRutina}
          onReanudarRutina={(r) => {
            if (sesionActivaInfo && sesionActivaInfo.registroId === r.id) {
              reanudarPartidaEnCurso();
            } else {
              abrirEjecutarRutina(r);
            }
          }}
          onVerResumenRutina={abrirVerResumenRutina}
        />

        {/* Modal Llenar Registro / Ejecutar Entrenamiento del Día */}
        <EjecutarEntrenamientoModal
          visible={modalEjecutarVisible}
          registro={registroEjecutar}
          fecha={diaActivo}
          modoReanudar={modoReanudar}
          modoResumen={modoResumenModal}
          onClose={async () => {
            setModalEjecutarVisible(false);
            setModoReanudar(false);
            setModoResumenModal(false);
            const active = await obtenerSesionActivaInfo();
            setSesionActivaInfo(active);
            cargar();
          }}
          onGuardado={async () => {
            setModalEjecutarVisible(false);
            setModoReanudar(false);
            setModoResumenModal(false);
            const active = await obtenerSesionActivaInfo();
            setSesionActivaInfo(active);
            cargar();
            cargarActividad();
          }}
        />
      </SafeAreaView>
    </FondoPantalla>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1 },
  contenidoDesplazable: { flexGrow: 1 },
  greeting: {
    paddingHorizontal: 1,
    flexShrink: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eyebrowDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: noir.pearl,
    shadowColor: '#E2EFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 4,
    elevation: 2,
  },
  eyebrowText: {
    color: noir.muted,
    fontFamily: fuentes.semiBold,
    fontSize: 9,
    letterSpacing: 1.3,
  },
  greetingTitle: {
    color: noir.text,
    fontFamily: fuentesEditorial.display,
    letterSpacing: -0.3,
    marginTop: 4,
  },
  greetingChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  greetingChip: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  greetingChipText: {
    color: noir.muted,
    fontFamily: fuentes.semiBold,
    fontSize: 10.5,
  },
  carouselWrap: {
    flexShrink: 0,
    marginBottom: 6,
  },
  resumenActividad: {
    flexShrink: 0,
    marginBottom: 8,
  },
  myDiaWrap: {
    width: '100%',
    paddingTop: 8,
    flexShrink: 0,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ctaMain: {
    flex: 1,
    minWidth: 0,
  },
  ctaManageBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
});

