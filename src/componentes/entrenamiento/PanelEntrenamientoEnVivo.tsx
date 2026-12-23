import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { fuentes, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import {
  obtenerBorradorSesion,
  obtenerSesionActivaInfo,
  subscribirSesionActiva,
  type BorradorSesion,
  type SesionActivaInfo,
} from '../../utilidades/sesionActiva';
import { formatearTiempo } from '../../utilidades/temporizador';
import { admiteAvisoEntrenamiento, enviarAvisoEntrenamiento } from '../../utilidades/avisoEntrenamiento';

/** Resumen local de la sesión. El editor sigue siendo el único lugar para registrar series. */
export default function PanelEntrenamientoEnVivo() {
  const { gutter, tabBarHeight, isKeyboardVisible } = useLayout();
  const [sesion, setSesion] = useState<SesionActivaInfo | null>(null);
  const [borrador, setBorrador] = useState<BorradorSesion | null>(null);
  const [expandido, setExpandido] = useState(false);
  const [ahora, setAhora] = useState(Date.now);
  const [visible, setVisible] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const revision = useRef(0);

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
        setMensaje('');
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
  const segundos = sesion.segsTranscurridos + (sesion.pausado ? 0 : Math.max(0, Math.floor((ahora - sesion.actualizadoEn) / 1000)));
  const tiempo = formatearTiempo(segundos);
  const ejercicio = borrador?.registroId === sesion.registroId
    ? borrador.ejerciciosState[borrador.ejercicioActivoIndex ?? 0]
    : null;
  const progreso = sesion.totalSeries ? Math.min(100, (sesion.seriesCompletadas / sesion.totalSeries) * 100) : 0;
  const abrir = () => router.navigate({ pathname: '/(tabs)', params: { reanudarSesion: sesion.registroId } });
  const avisar = async () => {
    setEnviando(true);
    setMensaje('');
    const resultado = await enviarAvisoEntrenamiento({
      registroId: sesion.registroId,
      nombre: sesion.nombreRutina,
      tiempo,
      completadas: sesion.seriesCompletadas,
      total: sesion.totalSeries,
      pausado: sesion.pausado,
    });
    setEnviando(false);
    setMensaje(resultado === 'enviado' ? 'Aviso enviado. Refleja el momento del envío.'
      : resultado === 'denegado' ? 'Permite las notificaciones en los ajustes del sitio o de la app.'
      : resultado === 'no_disponible' ? 'Este navegador no admite avisos.'
      : 'No se pudo enviar. En iPhone, instala RutinIA en la pantalla de inicio y revisa los permisos.');
  };

  return (
    <View pointerEvents="box-none" style={[styles.contenedor, { bottom: tabBarHeight + 8, left: gutter, right: gutter }]}>
      <View style={styles.tarjeta}>
        <Pressable accessibilityRole="button" accessibilityLabel={expandido ? 'Contraer resumen' : 'Expandir resumen'}
          accessibilityState={{ expanded: expandido }} onPress={() => setExpandido(!expandido)} style={styles.cabecera}>
          <View style={styles.icono}><Ionicons name="pulse" size={21} color={noir.info} /></View>
          <View style={styles.tituloContenedor}>
            <Text style={styles.estado}>{sesion.pausado ? 'ENTRENAMIENTO EN PAUSA' : 'ENTRENAMIENTO EN VIVO'}</Text>
            <Text numberOfLines={1} style={styles.titulo}>{sesion.nombreRutina}</Text>
          </View>
          <Text style={styles.tiempo}>{tiempo}</Text>
          <Ionicons name={expandido ? 'chevron-down' : 'chevron-up'} size={18} color={noir.muted} />
        </Pressable>
        <View style={styles.metricas}>
          <Text style={styles.detalle}>{sesion.seriesCompletadas}/{sesion.totalSeries} series</Text>
          <View style={styles.pista}><View style={[styles.relleno, { width: `${progreso}%` }]} /></View>
          <Text style={styles.porcentaje}>{Math.round(progreso)}%</Text>
        </View>
        {expandido && (
          <View style={styles.ampliado}>
            {ejercicio && <Text numberOfLines={2} style={styles.detalle}>Ejercicio actual · {ejercicio.nombre}</Text>}
            <View style={styles.acciones}>
              <Pressable accessibilityRole="button" onPress={abrir} style={styles.primario}>
                <Text style={styles.textoPrimario}>Abrir entrenamiento</Text>
              </Pressable>
              {admiteAvisoEntrenamiento() && (
                <Pressable accessibilityRole="button" disabled={enviando} onPress={avisar} style={styles.secundario}>
                  <Ionicons name="notifications-outline" size={17} color={noir.info} />
                  <Text style={styles.textoSecundario}>{enviando ? 'Enviando…' : 'Aviso de bloqueo'}</Text>
                </Pressable>
              )}
            </View>
            {mensaje !== '' && <Text accessibilityLiveRegion="polite" style={styles.detalle}>{mensaje}</Text>}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', zIndex: 20, alignItems: 'center' },
  tarjeta: {
    width: '100%', maxWidth: 540, borderRadius: 22, padding: 12,
    backgroundColor: '#141B20', borderWidth: 1, borderColor: '#345265',
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 }, elevation: 12,
  },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  icono: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#203844', alignItems: 'center', justifyContent: 'center' },
  tituloContenedor: { flex: 1, minWidth: 0 },
  estado: { color: noir.info, fontFamily: fuentes.semiBold, fontSize: 9, letterSpacing: 1 },
  titulo: { color: '#F3F6F8', fontFamily: fuentes.bold, fontSize: 16 },
  tiempo: { color: '#F3F6F8', fontFamily: fuentes.bold, fontSize: 18, fontVariant: ['tabular-nums'] },
  metricas: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 7 },
  detalle: { color: noir.muted, fontFamily: fuentes.medium, fontSize: 12 },
  porcentaje: { color: noir.info, fontFamily: fuentes.semiBold, fontSize: 12 },
  pista: { height: 5, flex: 1, borderRadius: 4, backgroundColor: '#303B42', overflow: 'hidden' },
  relleno: { height: '100%', borderRadius: 4, backgroundColor: noir.info },
  ampliado: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#303B42', gap: 9 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primario: { minHeight: 44, paddingHorizontal: 13, borderRadius: 15, backgroundColor: noir.info, justifyContent: 'center' },
  textoPrimario: { color: '#0B1820', fontFamily: fuentes.bold, fontSize: 13 },
  secundario: { minHeight: 44, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1, borderColor: '#345265', flexDirection: 'row', alignItems: 'center', gap: 5 },
  textoSecundario: { color: noir.info, fontFamily: fuentes.semiBold, fontSize: 13 },
});
