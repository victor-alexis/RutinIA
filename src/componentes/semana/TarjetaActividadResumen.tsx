import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { fuentes } from '../../constantes/colores';
import type { DatosActividad } from '../../servicios/resumenActividad';
import { aISO } from '../../utilidades/fechas';
import { Registro, Rutina } from '../../tipos';
import { calcularActividad, type VistaActividad } from '../../utilidades/actividad';
import PanelBrillo from '../comunes/PanelBrillo';

type Props = {
  compacta?: boolean;
  datos: DatosActividad | null;
  registrosDia: Registro[];
  fechaSeleccionada: Date;
  agregando: boolean;
  onAgregar: (rutina: Rutina) => void;
  onVerDetalle: (vista: VistaActividad) => void;
};

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const AIRE = '#75CEFF';

function BotonAgregar({ agregando, onPress }: { agregando: boolean; onPress: () => void }) {
  const escala = useSharedValue(1);
  const reducir = useReducedMotion();
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  useEffect(() => () => cancelAnimation(escala), [escala]);
  const mover = (valor: number) => {
    escala.set(withTiming(reducir ? 1 : valor, { duration: 140, easing: Easing.out(Easing.quad) }));
  };
  return (
    <Animated.View style={estilo}>
      <Pressable
        accessibilityRole="button"
        disabled={agregando}
        onPress={onPress}
        onPressIn={() => mover(0.96)}
        onPressOut={() => mover(1)}
        style={styles.boton}
      >
        <Ionicons name="add" color="#07151E" size={16} />
        <Text style={styles.botonTexto}>{agregando ? 'Añadiendo…' : 'Agregar al día'}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function TarjetaActividadResumen({ compacta = false, datos, registrosDia, fechaSeleccionada, agregando, onAgregar, onVerDetalle }: Props) {
  const { dias, fechaHoy, entrenamientos, fechas, diasSemana, pendientes, totalPlan, diasPlan } = calcularActividad(datos, fechaSeleccionada);
  const disponible = Boolean(datos && datos.estadoHistorial !== 'sin_datos');
  const plan = datos?.planActivo;
  const indiceHoy = dias.indexOf(fechaHoy);
  const sugerida = datos?.rutinasPlan.find((r) =>
    r.dia_sugerido === indiceHoy && !registrosDia.some((registro) => registro.rutina_id === r.id)
  );
  const programadasHoy = registrosDia.filter((r) => r.rutina_id || r.rutina_nombre || r.rutinas?.nombre);
  const esHoy = fechaHoy === aISO(new Date());
  const metricas = [
    { valor: disponible ? `${diasSemana}/7` : '—', etiqueta: 'Días entrenados', tipo: 'semana' as const },
    { valor: disponible && plan && diasPlan ? String(pendientes.length) : '—', etiqueta: 'Por entrenar del plan', tipo: 'pendientes' as const },
    { valor: disponible ? String(entrenamientos.length) : '—', etiqueta: 'Total entrenamientos', tipo: 'historial' as const },
  ];

  return (
    <PanelBrillo radius={20} style={[styles.panel, compacta && styles.panelCompacto]}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(72, 151, 201, 0.15)', 'rgba(72, 151, 201, 0.02)', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.encabezado}>
        <View style={styles.icono}><Ionicons name="pulse-outline" size={17} color={AIRE} /></View>
        <Text style={styles.titulo}>Actividad de entrenamiento</Text>
      </View>
      <Text style={styles.etiqueta}>Hasta el {fechaHoy} · semana de la fecha seleccionada</Text>
      <View style={styles.metricas}>
        {metricas.map((m, i) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${m.etiqueta}, ${m.valor}. Ver detalle`} onPress={() => onVerDetalle({ tipo: m.tipo })} key={m.etiqueta} style={({ pressed }) => [styles.metrica, i > 0 && styles.divisor, pressed && styles.pulsado]}>
            <Text style={styles.valor}>{m.valor}</Text>
            <Text style={styles.etiqueta}>{m.etiqueta}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.semana} accessibilityLabel={`${diasSemana} días entrenados esta semana`}>
        {dias.map((d, i) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Ver actividad del ${d}`} onPress={() => onVerDetalle({ tipo: 'dia', fecha: d })} key={d} style={styles.dia}>
            <View style={[styles.barra, fechas.has(d) && styles.barraActiva, i === indiceHoy && styles.barraHoy]} />
            <Text style={[styles.letra, i === indiceHoy && { color: AIRE }]}>{DIAS[i]}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => onVerDetalle({ tipo: 'plan' })} style={styles.plan}>
        <Ionicons name="layers-outline" color="#B9A7F5" size={15} />
        <Text style={styles.planNombre} numberOfLines={1}>{plan ? plan.nombre : 'Sin plan activo'}</Text>
        {plan && <Text style={styles.planTotal}>{disponible ? totalPlan : '—'} del plan</Text>}
        <Ionicons name="chevron-forward" color="#B9A7F5" size={14} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onVerDetalle({ tipo: 'historial' })} style={styles.enlace}>
        <Ionicons name="list-outline" color={AIRE} size={15} />
        <Text style={styles.enlaceTexto}>Ver historial y estadísticas</Text>
        <Ionicons name="chevron-forward" color={AIRE} size={14} />
      </Pressable>
      {datos?.estadoHistorial === 'cache' && <Text style={styles.etiqueta}>Historial guardado sin conexión</Text>}
      {datos?.estadoHistorial === 'sin_datos' && <Text style={styles.etiqueta}>No se pudo cargar el historial</Text>}
      {programadasHoy.length > 0 && (
        <View style={styles.programadas}>
          <Ionicons name="calendar-outline" size={14} color={AIRE} />
          <Text style={styles.programadasTexto} numberOfLines={2}>
            {esHoy ? 'Hoy' : 'Fecha seleccionada'} · {programadasHoy.map((r) => r.rutina_nombre || r.rutinas?.nombre || 'Rutina').join(' · ')}
          </Text>
        </View>
      )}
      {sugerida && (
        <View style={styles.sugerencia}>
          <View style={styles.sugerenciaTexto}>
            <Text style={styles.sugerenciaEtiqueta}>{esHoy ? 'SUGERIDO PARA HOY' : 'SUGERIDO PARA LA FECHA'}</Text>
            <Text style={styles.nombreRutina} numberOfLines={2}>{sugerida.nombre}</Text>
          </View>
          <BotonAgregar agregando={agregando} onPress={() => onAgregar(sugerida)} />
        </View>
      )}
    </PanelBrillo>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 12, gap: 8, flexShrink: 0 },
  panelCompacto: { padding: 10, gap: 5 },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icono: { width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(117,206,255,0.12)' },
  titulo: { color: '#F0F5FA', fontFamily: fuentes.bold, fontSize: 15, flex: 1 },
  metricas: { flexDirection: 'row' },
  metrica: { flex: 1, paddingHorizontal: 6 },
  pulsado: { opacity: 0.65 },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  enlaceTexto: { color: AIRE, fontFamily: fuentes.semiBold, fontSize: 12, flex: 1 },
  divisor: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.12)' },
  valor: { color: '#FFFFFF', fontFamily: fuentes.bold, fontSize: 22, lineHeight: 26 },
  etiqueta: { color: '#AAB5C2', fontFamily: fuentes.medium, fontSize: 10 },
  semana: { flexDirection: 'row', gap: 5 },
  dia: { flex: 1, alignItems: 'center', gap: 2 },
  barra: { width: '100%', height: 4, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  barraActiva: { backgroundColor: AIRE },
  barraHoy: { borderWidth: 1, borderColor: AIRE },
  letra: { color: '#AAB5C2', fontFamily: fuentes.semiBold, fontSize: 9 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.09)' },
  planNombre: { flex: 1, color: '#D7CBFF', fontFamily: fuentes.semiBold, fontSize: 12 },
  planTotal: { color: '#B9A7F5', fontFamily: fuentes.medium, fontSize: 11 },
  programadas: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  programadasTexto: { color: '#BCE8FF', fontFamily: fuentes.medium, fontSize: 12, flex: 1 },
  sugerencia: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, borderRadius: 12, padding: 9, backgroundColor: 'rgba(117,206,255,0.08)', borderWidth: 1, borderColor: 'rgba(117,206,255,0.24)' },
  sugerenciaTexto: { flex: 1, minWidth: 95 },
  sugerenciaEtiqueta: { color: AIRE, fontFamily: fuentes.bold, fontSize: 9, letterSpacing: 0.8 },
  nombreRutina: { color: '#FFFFFF', fontFamily: fuentes.bold, fontSize: 15 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#BCE8FF', borderRadius: 18, paddingHorizontal: 10, minHeight: 36 },
  botonTexto: { fontFamily: fuentes.bold, color: '#07151E', fontSize: 12 },
});
