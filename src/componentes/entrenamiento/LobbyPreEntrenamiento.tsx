import { memo, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { fuentes, noir } from '../../constantes/colores';
import { BotonMetalLiquido } from '../efectos/BotonMetalLiquido';
import EjercicioGif from './EjercicioGif';
import { obtenerGifEjercicio } from '../../servicios/ejerciciosGifs';
import { parsearEjercicioInfo } from '../../utilidades/ejercicios';
import { formatearPreviaSerie } from '../../utilidades/cargasEjercicio';
import { styles as modalStyles } from './EjecutarEntrenamientoModal.estilos';
import type { EjercicioState, HistoricoMap } from './tiposEntrenamiento';

interface Props {
  visible: boolean;
  fechaTexto: string;
  nombreRutina: string;
  ejercicios: EjercicioState[];
  totalSeriesEnSesion: number;
  historialMap: HistoricoMap;
  cargandoHistorial: boolean;
  claveHistorialFn: (nombre?: string | null) => string;
  contentMaxWidth: number;
  gutter: number;
  barBottomPadding: number;
  onClose: () => void;
  onIniciar: () => void;
}

function SkeletonPreviaLobby() {
  const opacidad = useSharedValue(0.35);
  useEffect(() => {
    opacidad.value = withRepeat(withTiming(0.8, { duration: 700 }), -1, true);
  }, [opacidad]);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return <Animated.View style={[localStyles.skeletonBadge, animStyle]} />;
}

const LobbyPreEntrenamiento = memo(function LobbyPreEntrenamiento({
  visible,
  fechaTexto,
  nombreRutina,
  ejercicios,
  totalSeriesEnSesion,
  historialMap,
  cargandoHistorial,
  claveHistorialFn,
  contentMaxWidth,
  gutter,
  barBottomPadding,
  onClose,
  onIniciar,
}: Props) {
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={[
        modalStyles.lobbyContainer,
        { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%', paddingHorizontal: gutter },
      ]}
    >
      {/* Header Lobby */}
      <View style={modalStyles.lobbyHeaderRow}>
        <Text style={modalStyles.modalBadgeText}>PRE-ENTRENAMIENTO • {fechaTexto}</Text>
        <Pressable onPress={onClose} style={modalStyles.closeIconButton} hitSlop={8}>
          <Ionicons name="close" size={22} color={noir.platinum} />
        </Pressable>
      </View>

      {/* Routine Card Banner */}
      <View style={modalStyles.lobbyHeroCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={modalStyles.lobbyIconBox}>
            <Ionicons name="flash" size={24} color={noir.lavender} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={modalStyles.lobbyTitleText} numberOfLines={1}>
              {nombreRutina}
            </Text>
            <Text style={modalStyles.lobbySubtext}>
              {ejercicios.length} {ejercicios.length === 1 ? 'Ejercicio' : 'Ejercicios'} planificados • {totalSeriesEnSesion} Series
            </Text>
          </View>
        </View>
        <View style={modalStyles.lobbyDivider} />
        <View style={modalStyles.lobbyGrid}>
          <View style={modalStyles.lobbyGridItem}>
            <Ionicons name="barbell-outline" size={16} color={noir.info} />
            <Text style={modalStyles.lobbyGridItemText}>Sobrecarga Activa</Text>
          </View>
          <View style={modalStyles.lobbyGridItem}>
            <Ionicons name="timer-outline" size={16} color={noir.mint} />
            <Text style={modalStyles.lobbyGridItemText}>Descanso Inteligente</Text>
          </View>
        </View>
      </View>

      {/* Lista rápida de Ejercicios del Día */}
      <View style={{ flex: 1, marginTop: 10 }}>
        <Text style={modalStyles.inputLabelText}>
          Ejercicios de la Rutina ({ejercicios.length}):
        </Text>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 20 }}
        >
          {ejercicios.map((ej, idx) => {
            const nombreLimpio = parsearEjercicioInfo({ nombre: ej.nombre }).nombreLimpio || ej.nombre;
            const gifInfo = obtenerGifEjercicio(nombreLimpio);
            const hist = historialMap[claveHistorialFn(ej.nombre)] ?? historialMap[ej.nombre];
            const mejorPrevia = hist?.series[0]
              ? formatearPreviaSerie({
                  ...hist.series[0],
                  esCardio: ej.esCardio,
                  esUnilateral: ej.esUnilateral,
                })
              : undefined;

            return (
              <View key={ej.id || `${ej.nombre}-${idx}`} style={localStyles.itemCard}>
                <View style={localStyles.thumb}>
                  <EjercicioGif
                    uri={gifInfo.gifUrl}
                    style={{ width: '90%', height: '90%' }}
                    contentFit="contain"
                    animated={false}
                    paused
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={localStyles.itemNombre} numberOfLines={1}>
                    {idx + 1}. {nombreLimpio}
                  </Text>
                  <View style={localStyles.itemMetaRow}>
                    <Text style={localStyles.itemSeries}>
                      {ej.series.length} {ej.series.length === 1 ? 'serie' : 'series'}
                    </Text>
                    {mejorPrevia ? (
                      <View style={localStyles.previaBadge}>
                        <Ionicons name="trending-up" size={10} color={noir.mint} />
                        <Text style={localStyles.previaText} numberOfLines={1}>
                          {mejorPrevia.replace('\n', ' · ')}
                        </Text>
                      </View>
                    ) : cargandoHistorial ? (
                      <SkeletonPreviaLobby />
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* Botón de Inicio de Impacto (nunca bloqueado por la carga de historial) */}
      <View style={{ paddingBottom: Math.max(barBottomPadding, 16), paddingTop: 10 }}>
        <BotonMetalLiquido
          titulo="¡INICIAR ENTRENAMIENTO!"
          onPress={onIniciar}
          tamano="lg"
          activo={visible}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Animated.View>
  );
});

export default LobbyPreEntrenamiento;

const localStyles = StyleSheet.create({
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderRadius: 12,
    padding: 9,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  thumb: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#05070B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemNombre: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 13.5,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  itemSeries: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  previaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: 'rgba(63, 242, 176, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(63, 242, 176, 0.25)',
    maxWidth: '68%',
  },
  previaText: {
    color: noir.mint,
    fontFamily: fuentes.bold,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },
  skeletonBadge: {
    width: 68,
    height: 14,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
});
