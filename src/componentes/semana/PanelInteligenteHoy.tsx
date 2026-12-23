import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { differenceInCalendarDays, endOfWeek } from 'date-fns';
import { fuentes, noir } from '../../constantes/colores';
import type { DatosActividad } from '../../servicios/resumenActividad';
import { calcularActividad, type VistaActividad } from '../../utilidades/actividad';
import type { SugerenciaSobrecarga } from '../../utilidades/sugerenciasProgreso';

type Props = {
  datos: DatosActividad | null;
  fechaSeleccionada: Date;
  sugerencias: SugerenciaSobrecarga[];
  onVerDetalle: (vista: VistaActividad) => void;
};

export default function PanelInteligenteHoy({
  datos,
  fechaSeleccionada,
  sugerencias,
  onVerDetalle,
}: Props) {
  const actividad = calcularActividad(datos, fechaSeleccionada);
  const planId = datos?.planActivo?.id || null;
  const tienePlan = Boolean(planId && actividad.diasPlan > 0);

  const hechosPlan = tienePlan
    ? new Set(
        actividad.entrenamientos
          .filter((r) => r.plan_id === planId && actividad.dias.includes(r.fecha))
          .map((r) => r.fecha)
      ).size
    : 0;
  const objetivoPlan = actividad.diasPlan;
  const faltanPlan = Math.max(0, actividad.pendientes.length);
  const progresoPlan =
    objetivoPlan > 0 ? Math.min(100, Math.round((hechosPlan / objetivoPlan) * 100)) : 0;

  const finSemana = endOfWeek(fechaSeleccionada, { weekStartsOn: 1 });
  const diasRestantes = Math.max(0, differenceInCalendarDays(finSemana, fechaSeleccionada));

  const sugerenciasVisibles = sugerencias.slice(0, 2);
  const tieneSugerencias = sugerenciasVisibles.length > 0;

  if (!tienePlan && !tieneSugerencias) {
    return null;
  }

  return (
    <View style={styles.card}>
      {tienePlan && (
        <Pressable
          onPress={() => onVerDetalle({ tipo: 'plan' })}
          style={({ pressed }) => [styles.planBlock, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Plan semanal, ${hechosPlan} de ${objetivoPlan}. Ver detalle`}
        >
          <View style={styles.planTopRow}>
            <View style={styles.planTitleRow}>
              <Ionicons name="layers-outline" size={14} color={noir.info} />
              <Text style={styles.planTitle}>
                Plan semanal · {hechosPlan}/{objetivoPlan}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.4)" />
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progresoPlan}%`,
                  backgroundColor: faltanPlan === 0 ? noir.mint : noir.info,
                },
              ]}
            />
          </View>

          <Text style={styles.planSub}>
            {faltanPlan > 0
              ? `Te faltan ${faltanPlan} ${faltanPlan === 1 ? 'rutina' : 'rutinas'} · quedan ${diasRestantes} ${diasRestantes === 1 ? 'día' : 'días'}`
              : '¡Plan de la semana completado!'}
          </Text>
        </Pressable>
      )}

      {tienePlan && tieneSugerencias && <View style={styles.divider} />}

      {tieneSugerencias && (
        <View style={styles.sugerenciasList}>
          {sugerenciasVisibles.map((item) => (
            <View key={item.nombre} style={styles.sugerenciaRow}>
              <View style={styles.sugerenciaIconWrap}>
                <Ionicons name="trending-up" size={13} color={noir.mint} />
              </View>
              <Text style={styles.sugerenciaText} numberOfLines={2}>
                <Text style={styles.sugerenciaNombre}>{item.nombre}: </Text>
                {item.texto}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
    backgroundColor: 'rgba(13, 16, 24, 0.82)',
    padding: 14,
    gap: 10,
  },
  pressed: {
    opacity: 0.78,
  },
  planBlock: {
    gap: 7,
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  planTitle: {
    color: noir.text,
    fontFamily: fuentes.bold,
    fontSize: 13,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  planSub: {
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 11.5,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.065)',
  },
  sugerenciasList: {
    gap: 8,
  },
  sugerenciaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sugerenciaIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: 'rgba(63, 242, 176, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(63, 242, 176, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sugerenciaText: {
    flex: 1,
    color: noir.platinum,
    fontFamily: fuentes.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  sugerenciaNombre: {
    color: noir.text,
    fontFamily: fuentes.bold,
  },
});
