import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, Text, View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from 'expo-router';
import Head from 'expo-router/head';
import { format, isSameDay, parseISO, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { fuentes, fuentesEditorial, noir } from '../../constantes/colores';
import DiaDetalleModal from '../../componentes/semana/DiaDetalleModal';
import EjecutarEntrenamientoModal from '../../componentes/entrenamiento/EjecutarEntrenamientoModal';
import FondoPantalla from '../../componentes/comunes/FondoPantalla';
import TarjetaDiaPrincipal from '../../componentes/semana/TarjetaDiaPrincipal';
import TarjetaActividadResumen from '../../componentes/semana/TarjetaActividadResumen';
import DetalleActividadModal from '../../componentes/semana/DetalleActividadModal';
import type { VistaActividad } from '../../utilidades/actividad';
import EncabezadoEditorial from '../../componentes/comunes/EncabezadoEditorial';
import CarruselSemana3D from '../../componentes/semana/CarruselSemana3D';
import { BotonMetalLiquido } from '../../componentes/efectos/BotonMetalLiquido';
import {
  registrosDeRango,
  resumenEntrenamientosDeRango,
  agregarRutinaAFechas,
} from '../../servicios/registros';
import { DatosActividad, obtenerDatosActividad } from '../../servicios/resumenActividad';
import {
  obtenerCuentaActiva,
  subscribirCambioCuenta,
} from '../../servicios/cuentas';
import { aISO, diasDeSemana } from '../../utilidades/fechas';
import { ordenarPorOrdenSesion } from '../../utilidades/reordenar';
import { seguro } from '../../utilidades/errores';
import {
  construirSaludoDinamico,
  TonoSaludo,
} from '../../utilidades/saludo';
import {
  EjercicioRegistro,
  Registro,
  Rutina,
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

function ContenedorInicio({ desplazable, children }: { desplazable: boolean; children: React.ReactNode }) {
  return desplazable ? (
    <ScrollView style={styles.contenedor} contentContainerStyle={styles.contenidoDesplazable} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : <View style={styles.contenedor}>{children}</View>;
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
  const administrarFijo = Platform.OS !== 'web' || width < 768;
  const inicioDesplazable = administrarFijo || isLandscape || height < 740;
  const tabBottomPadding = tabBarHeight + 12;
  const isFocused = useIsFocused();
  const [ref, setRef] = useState(new Date());
  const [diaActivo, setDiaActivo] = useState(new Date());
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [datosActividad, setDatosActividad] = useState<DatosActividad | null>(null);
  const [vistaActividad, setVistaActividad] = useState<VistaActividad | null>(null);
  const [rangoCargado, setRangoCargado] = useState('');
  const solicitudSemana = useRef(0);
  const [agregando, setAgregando] = useState(false);
  const agregandoRef = useRef(false);
  const solicitudActividad = useRef(0);
  const namespaceActividad = useRef(obtenerNamespaceDatos());
  const fechaActividad = useRef(aISO(new Date()));
  const [modalVisible, setModalVisible] = useState(false);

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
  // inicia, avanza o termina una sesión, o cuando se modifica cualquier rutina o plan
  useEffect(() => {
    const unsubSesion = subscribirSesionActiva((active) => {
      setSesionActivaInfo(active);
      cargar();
    });

    const unsubDatos = subscribirCambioDatos(() => {
      cargar();
      cargarActividad();
      seguro(async () => {
        const active = await obtenerSesionActivaInfo();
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

  const agregarSugerencia = async (rutina: Rutina) => {
    if (agregandoRef.current) return;
    agregandoRef.current = true;
    setAgregando(true);
    try {
      await seguro(async () => {
        const fecha = aISO(diaActivo);
        const actuales = await registrosDeRango(fecha, fecha);
        if (!actuales.some((r) => r.rutina_id === rutina.id)) {
          await agregarRutinaAFechas(rutina, [fecha]);
        }
        await cargarActividad();
        await cargar();
      });
    } finally {
      agregandoRef.current = false;
      setAgregando(false);
    }
  };

  const reanudarPartidaEnCurso = () => {
    if (!sesionActivaInfo) return;
    const targetSesion = sesionActivaInfo;
    setModoReanudar(true);

    // 2. Esperar al desmonte del modal y luego buscar el registro
    setTimeout(async () => {
      try {
        const regs = await registrosDeRango(targetSesion.fechaISO, targetSesion.fechaISO);
        let reg = regs.find((r) => r.id === targetSesion.registroId) || null;

        // Fallback 1: Buscar en los registros ya cargados en memoria
        if (!reg) {
          reg = registros.find((r) => r.id === targetSesion.registroId) || null;
        }

        // Fallback 2: Reconstruir registro a partir del borrador persistente en almacenamiento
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
    }, 150);
  };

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

  const saludo = (() => {
      if (!isSameDay(diaActivo, ahoraSaludo)) {
        const cantidad = registrosDelDia.filter((r) => r.rutina_id || r.rutina_nombre || r.rutinas?.nombre).length;
        const completadas = registrosDelDia.filter((r) => r.completado && (r.rutina_id || r.rutina_nombre || r.rutinas?.nombre)).length;
        return {
          eyebrow: format(diaActivo, "EEEE d 'de' MMMM", { locale: es }).toUpperCase(),
          titulo: diaActivo < ahoraSaludo ? 'Resumen del día' : 'Plan del día',
          detalle: !semanaLista ? 'Cargando las actividades de esta semana…'
            : cantidad ? `${cantidad} ${cantidad === 1 ? 'entrenamiento' : 'entrenamientos'} · ${completadas} completados`
              : 'Sin entrenamientos programados para esta fecha.',
          tono: 'info' as TonoSaludo,
        };
      }
      return construirSaludoDinamico({
        nombre: nombreCuenta,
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
        <ContenedorInicio desplazable={inicioDesplazable}>
        <View
          style={{
            ...(inicioDesplazable ? { flexGrow: 1 } : { flex: 1 }),
            width: '100%',
            maxWidth: contentMaxWidth,
            alignSelf: 'center',
            paddingHorizontal: gutter,
            paddingBottom: administrarFijo ? 8 : tabBottomPadding,
          }}
        >
          {/* CABECERA EDITORIAL COMPARTIDA: MARCA + AVATAR */}
          <EncabezadoEditorial
            title="RutinIA"
            mostrarLogo
            style={{
              paddingTop: isLandscape ? 2 : 4,
              marginBottom: isLandscape ? 4 : 12,
            }}
          />

          {/* SALUDO EDITORIAL DINÁMICO: HORA + MÉTRICAS */}
          <View
            onLayout={(evento) => setAnchoSaludo(evento.nativeEvent.layout.width - 2)}
            style={[
              styles.greeting,
              { marginBottom: isLandscape ? 6 : 12 },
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
            <Text style={styles.greetingDetail} numberOfLines={2}>
              {saludo.detalle}
            </Text>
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
            <TarjetaActividadResumen
              datos={datosActividad}
              registrosDia={registrosDelDia}
              fechaSeleccionada={diaActivo}
              agregando={agregando}
              onAgregar={agregarSugerencia}
              onVerDetalle={setVistaActividad}
            />
          </View>
          {vistaActividad && (
            <DetalleActividadModal vistaInicial={vistaActividad} datos={datosActividad} hoy={diaActivo} onClose={() => setVistaActividad(null)} />
          )}

          {/* Actividades y estados del día seleccionado */}
          <TarjetaDiaPrincipal
            alturaCompacta={inicioDesplazable}
            cargando={!semanaLista}
            fecha={diaActivo}
            registrosConRutina={registrosConRutina}
            notasDelDia={notasDelDia}
            ejerciciosExtras={ejerciciosExtras}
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
            onDescartarRutina={async () => {
              setSesionActivaInfo(null);
              cargar();
            }}
          />

          {!administrarFijo && <View style={styles.myDiaWrap}>
            <BotonMetalLiquido
              titulo="+ Administrar / Gestionar Día"
              onPress={() => setModalVisible(true)}
              activo={
                isFocused &&
                !modalVisible &&
                !modalEjecutarVisible
              }
              height={54}
              borderWidth={4}
              tamano="lg"
              style={{ alignSelf: 'stretch' }}
            />
          </View>}
        </View>
        </ContenedorInicio>

        {administrarFijo && (
          <View style={[
            styles.pieAdministrar,
            { maxWidth: contentMaxWidth, paddingHorizontal: gutter, paddingBottom: tabBarHeight + 6 },
          ]}>
            <BotonMetalLiquido
              titulo="+ Administrar / Gestionar Día"
              onPress={() => setModalVisible(true)}
              activo={isFocused && !modalVisible && !modalEjecutarVisible}
              height={50}
              borderWidth={4}
              tamano="lg"
              style={{ alignSelf: 'stretch' }}
            />
          </View>
        )}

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
  greetingDetail: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 1,
  },
  carouselWrap: {
    flexShrink: 0,
    marginBottom: 8,
  },
  resumenActividad: {
    flexShrink: 0,
    marginBottom: 10,
  },
  myDiaWrap: {
    width: '100%',
    paddingTop: 8,
    flexShrink: 0,
  },
  pieAdministrar: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: 6,
    flexShrink: 0,
  },
});

