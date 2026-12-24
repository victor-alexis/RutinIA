import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { fuentes, noir } from '../../constantes/colores';
import { vibrarBoton } from '../../utilidades/hapticos';
import { styles } from './EjecutarEntrenamientoModal.estilos';

const SENSACIONES_EJERCICIO = [
  { emoji: '🙂', etiqueta: 'Buena' },
  { emoji: '😐', etiqueta: 'Normal' },
  { emoji: '🔥', etiqueta: 'Alta fatiga' },
] as const;

interface Props {
  nombreEjercicioLimpio: string;
  notaFija?: string;
  notaEjercicio: string;
  soloLectura?: boolean;
  onFocusInput: () => void;
  onChangeNotaEjercicio: (texto: string) => void;
  onAlternarSensacion: (etiqueta: string) => void;
  onGuardarNotaFija: (texto: string) => void;
}

const TarjetaNotaEjercicio = memo(function TarjetaNotaEjercicio({
  nombreEjercicioLimpio,
  notaFija = '',
  notaEjercicio,
  soloLectura = false,
  onFocusInput,
  onChangeNotaEjercicio,
  onAlternarSensacion,
  onGuardarNotaFija,
}: Props) {
  const [notaEnfocada, setNotaEnfocada] = useState(false);
  const [editandoFija, setEditandoFija] = useState(false);
  const [borradorFija, setBorradorFija] = useState(notaFija);

  const abrirEditorFija = () => {
    vibrarBoton(10);
    setBorradorFija(notaFija);
    setEditandoFija(true);
    onFocusInput();
  };

  const confirmarFija = () => {
    vibrarBoton(12);
    onGuardarNotaFija(borradorFija.trim());
    setEditandoFija(false);
  };

  return (
    <View style={styles.focusNotesCard}>
      <LinearGradient
        colors={['rgba(92, 200, 255, 0.10)', 'rgba(92, 200, 255, 0.0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.focusNotesGlow}
        pointerEvents="none"
      />
      <View style={styles.focusNotesHeader}>
        <View style={styles.focusNotesIcon}>
          <Ionicons name="create-outline" size={15} color={noir.info} />
        </View>
        <View style={styles.focusNotesHeaderText}>
          <Text style={styles.focusNotesKicker}>NOTA DEL EJERCICIO</Text>
          <Text style={styles.focusNotesExerciseTitle} numberOfLines={1}>
            {nombreEjercicioLimpio}
          </Text>
        </View>
        <View style={styles.focusNotesBadge}>
          <Text style={styles.focusNotesBadgeText}>OPCIONAL</Text>
        </View>
      </View>

      {/* Nota técnica fija (Pinned Cue): persiste en todas las futuras sesiones */}
      {editandoFija ? (
        <View style={localStyles.pinnedBoxEdit}>
          <View style={localStyles.pinnedHeader}>
            <Ionicons name="pin" size={12} color={noir.champagne} />
            <Text style={localStyles.pinnedLabel}>RECORDATORIO TÉCNICO FIJO</Text>
          </View>
          <TextInput
            value={borradorFija}
            onChangeText={setBorradorFija}
            placeholder="Ej. Asiento en 4, agarre neutro, pausa 1s abajo..."
            placeholderTextColor="rgba(255, 255, 255, 0.35)"
            multiline
            autoFocus
            style={localStyles.pinnedInput}
          />
          <View style={localStyles.pinnedActions}>
            <Pressable
              onPress={() => setEditandoFija(false)}
              style={localStyles.pinnedBtnGhost}
            >
              <Text style={localStyles.pinnedBtnGhostText}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={confirmarFija} style={localStyles.pinnedBtnSave}>
              <Text style={localStyles.pinnedBtnSaveText}>Fijar cue</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          onPress={soloLectura ? undefined : abrirEditorFija}
          style={({ pressed }) => [
            localStyles.pinnedBox,
            Boolean(notaFija) && localStyles.pinnedBoxActive,
            pressed && !soloLectura && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Editar recordatorio técnico fijo del ejercicio"
        >
          <Ionicons
            name={notaFija ? 'pin' : 'pin-outline'}
            size={13}
            color={notaFija ? noir.champagne : noir.muted}
          />
          <Text
            style={[
              localStyles.pinnedText,
              Boolean(notaFija) && localStyles.pinnedTextActive,
            ]}
            numberOfLines={2}
          >
            {notaFija || 'Fijar cue técnico (asiento, agarre, ajuste…)'}
          </Text>
          {!soloLectura && (
            <Ionicons name="pencil-outline" size={12} color={noir.muted} />
          )}
        </Pressable>
      )}

      {/* Nota puntual de hoy */}
      <View
        style={[
          styles.focusNotesInputWrap,
          notaEnfocada && styles.focusNotesInputWrapFocused,
        ]}
      >
        <TextInput
          placeholder="Sensaciones u observaciones de la sesión de hoy…"
          placeholderTextColor="rgba(152, 161, 175, 0.52)"
          multiline
          value={notaEjercicio}
          onFocus={() => {
            onFocusInput();
            setNotaEnfocada(true);
          }}
          onBlur={() => setNotaEnfocada(false)}
          onChangeText={onChangeNotaEjercicio}
          editable={!soloLectura}
          inputMode="text"
          keyboardType="default"
          autoCapitalize="sentences"
          autoCorrect={true}
          textAlignVertical="top"
          style={styles.focusNotesInput}
        />
      </View>

      <View style={styles.focusNotesSensationBlock}>
        <Text style={styles.focusNotesSensationLabel}>SENSACIÓN DE HOY</Text>
        <View style={styles.focusNotesChipsRow}>
          {SENSACIONES_EJERCICIO.map(({ emoji, etiqueta }) => {
            const activo = notaEjercicio.toLowerCase().includes(etiqueta.toLowerCase());
            return (
              <Pressable
                key={etiqueta}
                onPress={() => onAlternarSensacion(etiqueta)}
                disabled={soloLectura}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
                style={({ pressed }) => [
                  styles.focusNotesChip,
                  activo && styles.focusNotesChipActivo,
                  pressed && { opacity: 0.78 },
                ]}
              >
                <Text style={styles.focusNotesChipEmoji}>{emoji}</Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.82}
                  style={[
                    styles.focusNotesChipText,
                    activo && styles.focusNotesChipTextActivo,
                  ]}
                >
                  {etiqueta}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
});

export default TarjetaNotaEjercicio;

const localStyles = StyleSheet.create({
  pinnedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
  },
  pinnedBoxActive: {
    borderStyle: 'solid',
    borderColor: 'rgba(255, 209, 102, 0.34)',
    backgroundColor: 'rgba(255, 209, 102, 0.075)',
  },
  pinnedText: {
    flex: 1,
    color: noir.muted,
    fontFamily: fuentes.medium,
    fontSize: 11.5,
    lineHeight: 15,
  },
  pinnedTextActive: {
    color: '#FFE8AD',
    fontFamily: fuentes.semiBold,
  },
  pinnedBoxEdit: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.42)',
    backgroundColor: 'rgba(255, 209, 102, 0.06)',
    gap: 8,
  },
  pinnedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pinnedLabel: {
    color: noir.champagne,
    fontFamily: fuentes.bold,
    fontSize: 8.5,
    letterSpacing: 0.7,
  },
  pinnedInput: {
    color: noir.text,
    fontFamily: fuentes.regular,
    fontSize: 12.5,
    minHeight: 40,
    textAlignVertical: 'top',
    padding: 0,
  },
  pinnedActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  pinnedBtnGhost: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  pinnedBtnGhostText: {
    color: noir.muted,
    fontFamily: fuentes.bold,
    fontSize: 10.5,
  },
  pinnedBtnSave: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: noir.champagne,
  },
  pinnedBtnSaveText: {
    color: '#1B1103',
    fontFamily: fuentes.black,
    fontSize: 10.5,
  },
});
