import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format, isValid, parseISO, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { fuentes } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import type { DatosActividad, EntrenamientoCompletado } from '../../servicios/resumenActividad';
import { obtenerHistorialEjercicio, registrosDeRango, type SesionHistorialEjercicio } from '../../servicios/registros';
import type { EjercicioRegistro, Registro } from '../../tipos';
import { calcularActividad, type VistaActividad } from '../../utilidades/actividad';
import { aISO } from '../../utilidades/fechas';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { formatearPreviaSplitCardio, formatearTiempoCardioCompacto, parsearTiempoAMinutos } from '../../utilidades/cardio';
import { parsearNotasSesion } from '../../utilidades/notasSesion';

const AZUL = '#75CEFF';
const fechaVisible = (fecha: string) => {
  const d = parseISO(fecha);
  return isValid(d) ? format(d, "EEEE d 'de' MMMM", { locale: es }) : fecha;
};
const duracion = (segundos?: number) => {
  if (!segundos) return 'Sin duración registrada';
  const min = Math.floor(segundos / 60);
  return min ? `${min} min ${segundos % 60 ? `${segundos % 60} s` : ''}`.trim() : `${segundos} s`;
};
const tituloVista = {
  semana: 'Actividad semanal', pendientes: 'Días por entrenar', historial: 'Historial de entrenamientos',
  plan: 'Plan activo', dia: 'Actividad del día',
};

function FilaEntrenamiento({ item, onPress }: { item: EntrenamientoCompletado; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.fila}>
      <View style={styles.icono}><Ionicons name="barbell-outline" color={AZUL} size={18} /></View>
      <View style={styles.flex}>
        <Text style={styles.nombre}>{item.rutina_nombre || 'Entrenamiento'}</Text>
        <Text style={styles.suave}>{fechaVisible(item.fecha)} · {item.plan_nombre || (item.plan_id ? 'Plan anterior' : 'Sin plan')}</Text>
        <Text style={styles.suave}>{duracion(item.duracionSegundos)}</Text>
      </View>
      <Ionicons name="chevron-forward" color={AZUL} size={17} />
    </Pressable>
  );
}

function ComparacionEjercicio({ ejercicio, registro }: { ejercicio: EjercicioRegistro; registro: Registro }) {
  const info = parsearEjercicioInfo(ejercicio);
  const [abierto, setAbierto] = useState(false);
  const [historial, setHistorial] = useState<SesionHistorialEjercicio[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);
  const realizados = info.detallesSets.filter((s) => s.completado && s.estado !== 'no_hecha');
  const valorActual = info.esCardio
    ? realizados.reduce((total, s) => total + parsearTiempoAMinutos(s.tiempoCardio), 0)
    : Math.max(Number(ejercicio.peso) || 0, ...realizados.flatMap((s) => [s.pesoD, s.pesoI].map((p) => Number((p || '').replace(',', '.')) || 0)));
  const anterior = historial?.find((s) => s.esCardio === info.esCardio && (info.esCardio ? s.tiempoTotalMin > 0 : s.mejorPeso > 0));
  const diferencia = anterior ? valorActual - (info.esCardio ? anterior.tiempoTotalMin : anterior.mejorPeso) : 0;
  const abrir = async () => {
    setAbierto(!abierto);
    if (abierto || historial || cargando) return;
    setCargando(true);
    setError(false);
    try {
      const sesiones = await obtenerHistorialEjercicio(info.nombreLimpio, registro.id);
      setHistorial(sesiones.filter((s) => s.fecha < registro.fecha).slice(0, 5));
    } catch { setError(true); } finally { setCargando(false); }
  };
  return (
    <View style={styles.bloque}>
      <Pressable accessibilityRole="button" onPress={abrir} style={styles.filaSimple}>
        <Ionicons name={info.esCardio ? 'heart-outline' : 'barbell-outline'} color={AZUL} size={17} />
        <View style={styles.flex}>
          <Text style={styles.nombre}>{info.nombreLimpio}</Text>
          <Text style={styles.suave}>{info.esCardio ? 'Cardio' : 'Fuerza'} · {info.seriesCompletadas}/{info.totalSeries} {info.esCardio ? 'splits' : 'series'}</Text>
        </View>
        <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} color={AZUL} size={17} />
      </Pressable>
      {abierto && (
        <View style={styles.subbloque}>
          {info.detallesSets.length ? info.detallesSets.map((s) => (
            <Text key={s.setNum} style={styles.suave}>
              {info.esCardio ? 'Split' : 'Serie'} {s.setNum} · {s.estado === 'no_hecha' ? 'Omitida' :
                info.esCardio ? formatearPreviaSplitCardio(s) || s.resumen || 'Sin datos' : s.resumen || 'Sin datos'}
            </Text>
          )) : <Text style={styles.suave}>{info.resumenVisual || 'Sin datos de series'}</Text>}
          <Text style={styles.subtitulo}>Sesiones anteriores</Text>
          {anterior && valorActual > 0 && <Text style={styles.suave}>
            Frente al {anterior.fecha} · {diferencia > 0 ? '+' : ''}{Number(diferencia.toFixed(2))} {info.esCardio ? 'min' : 'kg'}
          </Text>}
          {cargando && <ActivityIndicator color={AZUL} />}
          {error && <Text style={styles.suave}>No se pudo cargar la comparación. Cierra y vuelve a abrir.</Text>}
          {historial?.length === 0 && <Text style={styles.suave}>Sin sesiones anteriores registradas.</Text>}
          {historial?.map((s) => (
            <Text key={s.id} style={styles.suave}>
              {s.fecha} · {s.esCardio
                ? [s.tiempoTotalMin > 0 ? formatearTiempoCardioCompacto(s.tiempoTotalMin) : '', s.intensidadMedia > 0 ? `RPE ${s.intensidadMedia.toFixed(1)}` : '', s.distanciaTotalKm > 0 ? `${s.distanciaTotalKm.toFixed(2)} km` : ''].filter(Boolean).join(' · ') || 'Sin métricas'
                : [s.mejorPeso > 0 ? `${s.mejorPeso} kg` : '', s.repsMejorPeso > 0 ? `${s.repsMejorPeso} reps` : '', s.volumenKg > 0 ? `${s.volumenKg} kg de volumen` : ''].filter(Boolean).join(' · ') || 'Sin métricas'}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function DetalleRegistro({ item }: { item: EntrenamientoCompletado }) {
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    let vigente = true;
    registrosDeRango(item.fecha, item.fecha).then((filas) => {
      if (vigente) setRegistro(filas.find((r) => r.id === item.id) || null);
    }).catch(() => {}).finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [item.fecha, item.id]);
  if (cargando) return <ActivityIndicator color={AZUL} />;
  if (!registro) return <Text style={styles.suave}>No se pudo recuperar el detalle de esta sesión.</Text>;
  const nota = parsearNotasSesion(registro.notas);
  return (
    <View style={styles.lista}>
      <Text style={styles.nombre}>{fechaVisible(registro.fecha)} · {item.plan_nombre || (item.plan_id ? 'Plan anterior' : 'Sin plan')}</Text>
      <Text style={styles.suave}>{duracion(nota.duracionSegundos)}</Text>
      {!!nota.nota && <Text style={styles.suave}>{nota.nota}</Text>}
      <Text style={styles.subtitulo}>Ejercicios y progresión</Text>
      {registro.ejercicios_registro.filter((e) => !e.nombre.startsWith('📌')).map((e) => (
        <ComparacionEjercicio key={e.id} ejercicio={e} registro={registro} />
      ))}
    </View>
  );
}

export default function DetalleActividadModal({ vistaInicial, datos, hoy, onClose }: {
  vistaInicial: VistaActividad; datos: DatosActividad | null; hoy: Date; onClose: () => void;
}) {
  const { topInset, safeBottom, gutter, contentMaxWidth } = useLayout();
  const [vista, setVista] = useState(vistaInicial);
  const [seleccionado, setSeleccionado] = useState<EntrenamientoCompletado | null>(null);
  const [periodo, setPeriodo] = useState<'todos' | 'semana' | 'mes' | 'rango'>('todos');
  const [planFiltro, setPlanFiltro] = useState('todos');
  const [desde, setDesde] = useState(aISO(subDays(hoy, 30)));
  const [hasta, setHasta] = useState(aISO(hoy));
  const [limite, setLimite] = useState(30);
  const actividad = useMemo(() => calcularActividad(datos, hoy), [datos, hoy]);
  const mapaPlanes = new Map<string, string>();
  actividad.entrenamientos.forEach((e) => {
    if (e.plan_id) mapaPlanes.set(e.plan_id, e.plan_nombre || (datos?.planActivo?.id === e.plan_id ? datos.planActivo.nombre : 'Plan anterior'));
  });
  const planes = [...mapaPlanes.entries()];
  const rangoValido = /^\d{4}-\d{2}-\d{2}$/.test(desde) && /^\d{4}-\d{2}-\d{2}$/.test(hasta)
    && isValid(parseISO(desde)) && isValid(parseISO(hasta)) && desde <= hasta;
  const lista = actividad.entrenamientos.filter((e) => {
    if (vista.tipo === 'dia' && e.fecha !== vista.fecha) return false;
    if (vista.tipo === 'semana' && !actividad.dias.includes(e.fecha)) return false;
    if (vista.tipo === 'plan' && e.plan_id !== datos?.planActivo?.id) return false;
    if (planFiltro !== 'todos' && (planFiltro === 'sin_plan' ? !!e.plan_id : e.plan_id !== planFiltro)) return false;
    if (periodo === 'semana' && !actividad.dias.includes(e.fecha)) return false;
    if (periodo === 'mes' && e.fecha < aISO(subDays(hoy, 29))) return false;
    if (periodo === 'rango' && (!rangoValido || e.fecha < desde || e.fecha > hasta)) return false;
    return true;
  });
  const irHistorial = (filtro = 'todos') => {
    setPlanFiltro(filtro); setPeriodo('todos'); setLimite(30); setVista({ tipo: 'historial' }); setSeleccionado(null);
  };
  const volver = () => {
    if (seleccionado) { setSeleccionado(null); return; }
    if (vista.tipo !== vistaInicial.tipo || vista.fecha !== vistaInicial.fecha) {
      setVista(vistaInicial); setPlanFiltro('todos'); setPeriodo('todos'); return;
    }
    onClose();
  };
  const mostrarLista = vista.tipo !== 'pendientes' && vista.tipo !== 'plan';
  const disponible = datos && datos.estadoHistorial !== 'sin_datos';
  return (
    <Modal visible animationType="slide" onRequestClose={volver} presentationStyle="fullScreen">
      <View style={[styles.pantalla, { paddingTop: topInset, paddingBottom: safeBottom }]}>
        <View style={[styles.contenido, { maxWidth: contentMaxWidth, paddingHorizontal: gutter }]}>
          <View style={styles.cabecera}>
            <Pressable accessibilityRole="button" accessibilityLabel="Volver o cerrar" onPress={volver} style={styles.cerrar}>
              <Ionicons name={seleccionado || vista.tipo !== vistaInicial.tipo ? 'arrow-back' : 'close'} color="#FFF" size={22} />
            </Pressable>
            <Text style={[styles.titulo, styles.flex]}>{seleccionado ? seleccionado.rutina_nombre || 'Entrenamiento' : tituloVista[vista.tipo]}</Text>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
            {seleccionado ? <DetalleRegistro key={seleccionado.id} item={seleccionado} /> : (
              <>
                <Text style={styles.suave}>Resumen hasta el {fechaVisible(aISO(hoy))}.</Text>
                {!disponible && <Text style={styles.aviso}>El historial todavía no está disponible.</Text>}
                {datos?.estadoHistorial === 'cache' && <Text style={styles.aviso}>Mostrando el historial guardado en el dispositivo.</Text>}
                {vista.tipo === 'semana' && (
                  <View style={styles.bloque}>
                    <Text style={styles.subtitulo}>{actividad.diasSemana} de 7 días entrenados</Text>
                    {actividad.dias.map((d, i) => (
                      <Pressable key={d} accessibilityRole="button" disabled={d > actividad.fechaHoy} style={styles.filaSimple} onPress={() => { setVista({ tipo: 'dia', fecha: d }); setPeriodo('todos'); setPlanFiltro('todos'); }}>
                        <Ionicons name={actividad.fechas.has(d) ? 'checkmark-circle' : 'ellipse-outline'} color={actividad.fechas.has(d) ? AZUL : '#718092'} size={18} />
                        <Text style={[styles.nombre, styles.flex]}>{fechaVisible(d)}</Text>
                        <Text style={styles.suave}>{d > actividad.fechaHoy ? 'Tras el corte' : `${actividad.entrenamientos.filter((e) => e.fecha === d).length} sesiones`}</Text>
                        <Ionicons name="chevron-forward" color={AZUL} size={15} />
                      </Pressable>
                    ))}
                  </View>
                )}
                {vista.tipo === 'pendientes' && (
                  <View style={styles.lista}>
                    <Text style={styles.subtitulo}>{datos?.planActivo ? datos.planActivo.nombre : 'Sin plan activo'}</Text>
                    <Text style={styles.suave}>Días restantes desde la fecha seleccionada según el plan activo actual. Un día del plan se cumple al completar una sesión de ese plan.</Text>
                    {datos?.planActivo && !actividad.diasPlan && <Text style={styles.suave}>El plan aún no tiene días sugeridos asignados.</Text>}
                    {!!actividad.diasPlan && actividad.pendientes.length === 0 && <Text style={styles.suave}>No quedan días programados pendientes esta semana.</Text>}
                    {actividad.pendientes.map((d) => <View key={d} style={styles.bloque}><Text style={styles.nombre}>{fechaVisible(d)}</Text><Text style={styles.suave}>{datos?.rutinasPlan.filter((r) => r.dia_sugerido === actividad.dias.indexOf(d)).map((r) => r.nombre).join(' · ')}</Text></View>)}
                    {actividad.omitidos.length > 0 && <Text style={styles.suave}>Días sugeridos anteriores sin sesión: {actividad.omitidos.map(fechaVisible).join(' · ')}</Text>}
                  </View>
                )}
                {vista.tipo === 'plan' && (
                  <View style={styles.lista}>
                    <Text style={styles.subtitulo}>{datos?.planActivo?.nombre || 'Sin plan activo'}</Text>
                    {datos?.planActivo && <>
                      <Text style={styles.suave}>{actividad.totalPlan} entrenamientos completados con este plan.</Text>
                      <Pressable accessibilityRole="button" style={styles.chip} onPress={() => irHistorial(datos.planActivo!.id)}><Text style={styles.chipTexto}>Ver historial del plan</Text></Pressable>
                      {datos.rutinasPlan.map((r) => <View key={r.id} style={styles.bloque}><Text style={styles.nombre}>{r.nombre}</Text><Text style={styles.suave}>{r.dia_sugerido != null && actividad.dias[r.dia_sugerido] ? fechaVisible(actividad.dias[r.dia_sugerido]) : 'Sin día sugerido'}</Text></View>)}
                    </>}
                  </View>
                )}
                {mostrarLista && <>
                  {vista.tipo === 'historial' && <>
                    <Text style={styles.suave}>{actividad.entrenamientos.length} sesiones · {actividad.fechas.size} días entrenados en total</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                      {(['todos', 'semana', 'mes', 'rango'] as const).map((p) => <Pressable key={p} accessibilityRole="button" style={[styles.chip, periodo === p && styles.chipActivo]} onPress={() => { setPeriodo(p); setLimite(30); }}><Text style={styles.chipTexto}>{{ todos: 'Todo', semana: 'Esta semana', mes: '30 días', rango: 'Rango' }[p]}</Text></Pressable>)}
                    </ScrollView>
                    {periodo === 'rango' && <View style={styles.filaSimple}>
                      <TextInput accessibilityLabel="Fecha desde" value={desde} onChangeText={setDesde} placeholder="AAAA-MM-DD" placeholderTextColor="#788594" style={styles.entrada} />
                      <Text style={styles.suave}>a</Text>
                      <TextInput accessibilityLabel="Fecha hasta" value={hasta} onChangeText={setHasta} placeholder="AAAA-MM-DD" placeholderTextColor="#788594" style={styles.entrada} />
                    </View>}
                    {periodo === 'rango' && !rangoValido && <Text style={styles.aviso}>Introduce fechas válidas en formato AAAA-MM-DD.</Text>}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                      {[['todos', 'Todos los planes'], ['sin_plan', 'Sin plan'], ...planes].map(([id, nombre]) => <Pressable key={id} accessibilityRole="button" style={[styles.chip, planFiltro === id && styles.chipActivo]} onPress={() => { setPlanFiltro(id); setLimite(30); }}><Text style={styles.chipTexto}>{nombre}</Text></Pressable>)}
                    </ScrollView>
                  </>}
                  <Text style={styles.subtitulo}>{vista.tipo === 'dia' && vista.fecha ? fechaVisible(vista.fecha) : 'Entrenamientos'} · {lista.length}</Text>
                  {lista.slice(0, limite).map((item) => <FilaEntrenamiento key={item.id} item={item} onPress={() => setSeleccionado(item)} />)}
                  {lista.length > limite && <Pressable accessibilityRole="button" style={styles.chip} onPress={() => setLimite(limite + 30)}><Text style={styles.chipTexto}>Mostrar más</Text></Pressable>}
                  {!lista.length && disponible && <Text style={styles.suave}>No hay entrenamientos para estos filtros.</Text>}
                </>}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#0B1017', alignItems: 'center' },
  contenido: { flex: 1, width: '100%' },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#26313D' },
  cerrar: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#1A2530', alignItems: 'center', justifyContent: 'center' },
  titulo: { color: '#F4F8FC', fontFamily: fuentes.bold, fontSize: 21 },
  flex: { flex: 1 },
  scroll: { paddingVertical: 16, gap: 12 },
  lista: { gap: 10 },
  bloque: { padding: 14, borderRadius: 16, backgroundColor: '#151D27', borderWidth: 1, borderColor: '#263442', gap: 8 },
  subbloque: { gap: 7, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#263442' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 16, backgroundColor: '#151D27', borderWidth: 1, borderColor: '#263442' },
  filaSimple: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 42 },
  icono: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#203242', alignItems: 'center', justifyContent: 'center' },
  nombre: { color: '#F0F5FA', fontFamily: fuentes.semiBold, fontSize: 15 },
  subtitulo: { color: AZUL, fontFamily: fuentes.bold, fontSize: 15 },
  suave: { color: '#AAB7C5', fontFamily: fuentes.medium, fontSize: 13, lineHeight: 19 },
  aviso: { color: '#F5C879', fontFamily: fuentes.medium, fontSize: 13 },
  chips: { gap: 8, paddingVertical: 3 },
  chip: { borderWidth: 1, borderColor: '#334453', backgroundColor: '#151D27', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  chipActivo: { backgroundColor: '#20394B', borderColor: AZUL },
  chipTexto: { color: '#D5E9F6', fontFamily: fuentes.semiBold, fontSize: 12 },
  entrada: { flex: 1, color: '#FFF', backgroundColor: '#151D27', borderColor: '#334453', borderWidth: 1, borderRadius: 10, padding: 10 },
});
