import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { fuentes, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import { vibrarBoton, vibrarExito } from '../../utilidades/hapticos';
import {
  alternarPausaDesdeMiniPanel,
  completarSerieActualDesdeMiniPanel,
  obtenerBorradorSesion,
  obtenerSesionActivaInfo,
  subscribirSesionActiva,
  type BorradorSesion,
  type SesionActivaInfo,
} from '../../utilidades/sesionActiva';
import { formatearTiempo } from '../../utilidades/temporizador';

/** Resumen local interactivo de la sesión con acciones rápidas de pausa y serie. */
export default function PanelEntrenamientoEnVivo() {
  const { gutter, tabBarHeight, isKeyboardVisible } = useLayout();
  const [sesion, setSesion] = useState<SesionActivaInfo | null>(null);
  const [borrador, setBorrador] = useState<BorradorSesion | null>(null);
  const [expandido, setExpandido] = useState(false);
  const [ahora, setAhora] = useState(Date.now);
  const [visible, setVisible] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const revision = useRef(0);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let montado = true;
    const aplicar = (info: SesionActivaInfo | null) => {
      const actual = ++revision.current;
      if (!montado) return;
      setSesion(info);
      setAhora(Date.now());
      if (!info) {
        setBorrador(null);
        setExpandido(false);
        return;
      }
      obtenerBorradorSesion(info.registroId).then((datos) => {
        if (montado && actual === revision.current) setBorrador(datos);
      });
    };
    const inicial = revision.current;
    obtenerSesionActivaInfo().then((info) => {
      if (montado && inicial === revision.current) aplicar(info);
    });
    const cancelar = subscribirSesionActiva(aplicar);
    return () => {
      montado = false;
      cancelar();
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const cambiar = (estado: string) => {
      setVisible(estado === 'active');
      if (estado === 'active') setAhora(Date.now());
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const alCambiar = () => cambiar(document.visibilityState === 'visible' ? 'active' : 'background');
      alCambiar();
      document.addEventListener('visibilitychange', alCambiar);
      return () => document.removeEventListener('visibilitychange', alCambiar);
    }
    const sub = AppState.addEventListener('change', cambiar);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!sesion || sesion.pausado || !visible) return;
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, [sesion, visible]);

  if (!sesion || isKeyboardVisible) return null;
  const segundos =
    sesion.segsTranscurridos +
    (sesion.pausado ? 0 : Math.max(0, Math.floor((ahora - sesion.actualizadoEn) / 1000)));
  const tiempo = formatearTiempo(segundos);
  const ejercicio =
    borrador?.registroId === sesion.registroId
      ? borrador.ejerciciosState[borrador.ejercicioActivoIndex ?? 0]
      : null;
  const progreso = sesion.totalSeries
    ? Math.min(100, (sesion.seriesCompletadas / sesion.totalSeries) * 100)
    : 0;
  const abrir = () =>
    router.navigate({ pathname: '/(tabs)', params: { reanudarSesion: sesion.registroId } });

  const mostrarFeedback = (texto: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedback(texto);
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 2200);
  };

  const manejarPausa = async () => {
    vibrarBoton(12);
    const info = await alternarPausaDesdeMiniPanel(sesion.registroId);
    if (info) {
      mostrarFeedback(info.pausado ? 'Sesión en pausa' : 'Sesión reanudada');
    }
  };

  const manejarCompletarSerie = async () => {
    const res = await completarSerieActualDesdeMiniPanel(sesion.registroId);
    if (res) {
      vibrarExito();
      mostrarFeedback(res.mensaje);
    }
  };

  const quedanSeries = sesion.seriesCompletadas < sesion.totalSeries;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.contenedor, { bottom: tabBarHeight + 8, left: gutter, right: gutter }]}
    >
      <View style={styles.tarjeta}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expandido ? 'Contraer resumen' : 'Expandir resumen'}
          accessibilityState={{ expanded: expandido }}
          onPress={() => {
            vibrarBoton(8);
            setExpandido(!expandido);
          }}
          style={styles.cabecera}
        >
          <View style={[styles.icono, sesion.pausado && styles.iconoPausado]}>
            <Ionicons
              name={sesion.pausado ? 'pause' : 'pulse'}
              size={20}
              color={sesion.pausado ? noir.champagne : noir.info}
            />
          </View>
          <View style={styles.tituloContenedor}>
            <Text style={[styles.estado, sesion.pausado && styles.estadoPausado]}>
              {sesion.pausado ? 'ENTRENAMIENTO EN PAUSA' : 'ENTRENAMIENTO EN VIVO'}
            </Text>
            <Text numberOfLines={1} style={styles.titulo}>
              {sesion.nombreRutina}
            </Text>
          </View>
          <Text style={styles.tiempo}>{tiempo}</Text>
          <Ionicons
            name={expandido ? 'chevron-down' : 'chevron-up'}
            size={18}
            color={noir.muted}
          />
        </Pressable>

        <View style={styles.metricas}>
          <Text style={styles.detalle}>
            {sesion.seriesCompletadas}/{sesion.totalSeries} series
          </Text>
          <View style={styles.pista}>
            <View style={[styles.relleno, { width: `${progreso}%` }]} />
          </View>
          <Text style={styles.porcentaje}>{Math.round(progreso)}%</Text>
        </View>

        {expandido && (
          <Animated.View
            entering={FadeIn.duration(160)}
            exiting={FadeOut.duration(120)}
            style={styles.ampliado}
          >
            {ejercicio && (
              <Text numberOfLines={2} style={styles.detalle}>
                Ejercicio actual · {ejercicio.nombre}
              </Text>
            )}
            {Boolean(feedback) && (
              <Text style={styles.feedbackText} numberOfLines={1}>
                ✓ {feedback}
              </Text>
            )}
            <View style={styles.acciones}>
              <Pressable
                accessibilityRole="button"
                onPress={manejarPausa}
                style={({ pressed }) => [styles.secundario, pressed && { opacity: 0.78 }]}
              >
                <Ionicons
                  name={sesion.pausado ? 'play' : 'pause'}
                  size={14}
                  color={sesion.pausado ? noir.champagne : noir.platinum}
                />
                <Text style={styles.textoSecundario}>
                  {sesion.pausado ? 'Reanudar' : 'Pausar'}
                </Text>
              </Pressable>
              {quedanSeries && (
                <Pressable
                  accessibilityRole="button"
                  onPress={manejarCompletarSerie}
                  style={({ pressed }) => [styles.exito, pressed && { opacity: 0.78 }]}
                >
                  <Ionicons name="checkmark" size={15} color="#06120D" />
                  <Text style={styles.textoExito}>Completar serie</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={abrir}
                style={({ pressed }) => [styles.primario, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.textoPrimario}>Abrir</Text>
              </Pressable>
            </View>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', zIndex: 20, alignItems: 'center' },
  tarjeta: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 22,
    padding: 12,
    backgroundColor: '#141B20',
    borderWidth: 1,
    borderColor: '#345265',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 12,
  },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  icono: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#203844',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoPausado: {
    backgroundColor: 'rgba(255, 209, 102, 0.14)',
  },
  tituloContenedor: { flex: 1, minWidth: 0 },
  estado: { color: noir.info, fontFamily: fuentes.semiBold, fontSize: 9, letterSpacing: 1 },
  estadoPausado: { color: noir.champagne },
  titulo: { color: '#F3F6F8', fontFamily: fuentes.bold, fontSize: 16 },
  tiempo: {
    color: '#F3F6F8',
    fontFamily: fuentes.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  metricas: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 7 },
  detalle: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  porcentaje: {
    color: noir.info,
    fontFamily: fuentes.semiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pista: { height: 5, flex: 1, borderRadius: 4, backgroundColor: '#303B42', overflow: 'hidden' },
  relleno: { height: '100%', borderRadius: 4, backgroundColor: noir.info },
  ampliado: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#303B42',
    gap: 9,
  },
  feedbackText: {
    color: noir.mint,
    fontFamily: fuentes.bold,
    fontSize: 11.5,
  },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secundario: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  textoSecundario: { color: noir.platinum, fontFamily: fuentes.bold, fontSize: 12.5 },
  exito: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: noir.mint,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textoExito: { color: '#06120D', fontFamily: fuentes.black, fontSize: 12.5 },
  primario: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: noir.info,
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  textoPrimario: { color: '#0B1820', fontFamily: fuentes.bold, fontSize: 12.5 },
});
