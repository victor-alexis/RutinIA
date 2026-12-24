import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, fuentes, noir } from '../../constantes/colores';
import { vibrarBoton } from '../../utilidades/hapticos';
import type { PreferenciaCargaEjercicio } from '../../utilidades/cargasEjercicio';
import { styles } from './EjecutarEntrenamientoModal.estilos';
import type {
  ConfirmacionDuplicadoData,
  ConfirmacionEliminarData,
  ConfirmacionPermanenteData,
  EjercicioState,
  SheetActivo,
} from './tiposEntrenamiento';

const OPCIONES_DESCANSO = [0, 60, 90, 120, 150, 180] as const;

interface Props {
  sheetActivo: SheetActivo;
  ejerciciosState: EjercicioState[];
  indexValido: number;
  modoCompactoHero: boolean;
  detectarCardio: (nombre: string, explicito?: boolean) => boolean;
  obtenerPreferenciaEjercicio: (ej: EjercicioState) => PreferenciaCargaEjercicio;
  resumenHerenciaPermanente: (ej: EjercicioState) => string;
  onCerrar: () => void;
  onActualizarSheet: (siguiente: SheetActivo) => void;
  onAbrirSelectorAgregar: (modo: 'solo_hoy' | 'rutina', posicion: number) => void;
  onToggleRepsParciales: (ejIdx: number, sIdx: number, valorDirecto?: number) => void;
  onFocusParciales: (ejIdx: number, sIdx: number) => void;
  onToggleDropset: (ejIdx: number, sIdx: number) => void;
  onDuplicarSerie: (ejIdx: number, sIdx: number) => void;
  onEliminarSerie: (ejIdx: number, sIdx: number) => void;
  onEstablecerUnilateral: (ejIdx: number, activar: boolean) => void;
  onAbrirConfigPlacas: (ejIdx: number) => void;
  onAbrirPrevia: (ejIdx: number) => void;
  onAbrirReemplazo: (ejIdx: number) => void;
  onElegirModoReemplazo: (ejIdx: number, modo: 'solo_hoy' | 'rutina') => void;
  onEliminarEjercicio: (ejIdx: number) => void;
  onToggleSuperserieConSiguiente: (ejIdx: number) => void;
  onCambiarDescansoEjercicio: (ejIdx: number, segundos: number) => void;
  onToggleCompactoHero: () => void;
  onAbrirReordenarLista?: () => void;
  onConfirmarPermanente: (data: ConfirmacionPermanenteData) => void;
  onConfirmarEliminar: (data: ConfirmacionEliminarData) => void;
  onConfirmarDuplicado: (data: ConfirmacionDuplicadoData) => void;
}

/**
 * Contenedor único de bottom sheets y diálogos secundarios del entrenamiento.
 * Reemplaza los múltiples `<Modal>` independientes con `setTimeout(..., 150)`
 * por una sola máquina de estados (`sheetActivo`).
 */
export default function SheetsEntrenamiento({
  sheetActivo,
  ejerciciosState,
  indexValido,
  modoCompactoHero,
  detectarCardio,
  obtenerPreferenciaEjercicio,
  resumenHerenciaPermanente,
  onCerrar,
  onActualizarSheet,
  onAbrirSelectorAgregar,
  onToggleRepsParciales,
  onFocusParciales,
  onToggleDropset,
  onDuplicarSerie,
  onEliminarSerie,
  onEstablecerUnilateral,
  onAbrirConfigPlacas,
  onAbrirPrevia,
  onAbrirReemplazo,
  onElegirModoReemplazo,
  onEliminarEjercicio,
  onToggleSuperserieConSiguiente,
  onCambiarDescansoEjercicio,
  onToggleCompactoHero,
  onAbrirReordenarLista,
  onConfirmarPermanente,
  onConfirmarEliminar,
  onConfirmarDuplicado,
}: Props) {
  if (!sheetActivo) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onCerrar}
    >
      <Pressable style={styles.sheetBackdrop} onPress={onCerrar}>
        {sheetActivo.tipo === 'alcance_agregar' && (
          <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Añadir ejercicio</Text>
            <Text style={styles.sheetSubtitle}>Elige dónde guardarlo y su posición en la sesión.</Text>
            {(['solo_hoy', 'rutina'] as const).map((modo) => (
              <Pressable
                key={modo}
                onPress={() => onActualizarSheet({ ...sheetActivo, modo })}
                style={[styles.sheetOption, sheetActivo.modo === modo && { borderColor: noir.info }]}
              >
                <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.13)' }]}>
                  <Ionicons
                    name={modo === 'solo_hoy' ? 'today-outline' : 'repeat-outline'}
                    size={18}
                    color={noir.info}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetOptionText}>
                    {modo === 'solo_hoy' ? 'Solo esta sesión' : 'Guardar también en la rutina'}
                  </Text>
                </View>
                {sheetActivo.modo === modo && (
                  <Ionicons name="checkmark-circle" size={17} color={noir.mint} />
                )}
              </Pressable>
            ))}
            <Text style={[styles.sheetSubtitle, { marginTop: 4 }]}>POSICIÓN</Text>
            {(['final', 'despues'] as const).map((posicion) => (
              <Pressable
                key={posicion}
                onPress={() => onActualizarSheet({ ...sheetActivo, posicion })}
                style={[styles.sheetOption, sheetActivo.posicion === posicion && { borderColor: noir.info }]}
              >
                <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(63, 242, 176, 0.1)' }]}>
                  <Ionicons
                    name={posicion === 'final' ? 'arrow-down' : 'arrow-forward'}
                    size={17}
                    color={noir.mint}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetOptionText}>
                    {posicion === 'final' ? 'Al final' : `Después del ejercicio ${indexValido + 1}`}
                  </Text>
                </View>
                {sheetActivo.posicion === posicion && (
                  <Ionicons name="checkmark-circle" size={17} color={noir.mint} />
                )}
              </Pressable>
            ))}
            <View style={styles.dialogActions}>
              <Pressable onPress={onCerrar} style={styles.dialogBtnSecondary}>
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const pos =
                    sheetActivo.posicion === 'final'
                      ? ejerciciosState.length
                      : indexValido + 1;
                  const modo = sheetActivo.modo;
                  onCerrar();
                  onAbrirSelectorAgregar(modo, pos);
                }}
                style={styles.dialogBtnPrimary}
              >
                <Text style={styles.dialogBtnPrimaryText}>Elegir ejercicio</Text>
              </Pressable>
            </View>
          </Pressable>
        )}

        {sheetActivo.tipo === 'serie_menu' &&
          ejerciciosState[sheetActivo.ejIdx]?.series[sheetActivo.sIdx] && (() => {
            const { ejIdx, sIdx } = sheetActivo;
            const currentSerie = ejerciciosState[ejIdx].series[sIdx];
            return (
              <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
                <View style={styles.sheetHandle} />
                <View style={{ gap: 10 }}>
                  <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: colores.borde }}>
                    <Text style={styles.sheetTitle}>Opciones Serie #{sIdx + 1}</Text>
                    <Text style={styles.sheetSubtitle}>{ejerciciosState[ejIdx].nombre}</Text>
                  </View>

                  <View style={styles.sheetConfigBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                        <Ionicons name="flash" size={18} color="#F59E0B" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>
                          {currentSerie.tieneParciales
                            ? `Reps Parciales: +${currentSerie.repsParciales || 3}p`
                            : 'Activar reps parciales (+p)'}
                        </Text>
                        <Text style={styles.sheetOptionSubtext}>
                          {currentSerie.tieneParciales
                            ? 'Ajusta la cifra tras el fallo muscular'
                            : 'Repeticiones extras tras el fallo'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          const activando = !currentSerie.tieneParciales;
                          onToggleRepsParciales(ejIdx, sIdx);
                          if (activando) {
                            onFocusParciales(ejIdx, sIdx);
                            onCerrar();
                          }
                        }}
                        style={[
                          styles.switchBadgeMini,
                          currentSerie.tieneParciales
                            ? styles.switchBadgeMiniActivo
                            : styles.switchBadgeMiniInactivo,
                        ]}
                      >
                        <Text
                          style={[
                            styles.switchBadgeMiniText,
                            currentSerie.tieneParciales && { color: '#F59E0B' },
                          ]}
                        >
                          {currentSerie.tieneParciales ? 'QUITAR' : 'ACTIVAR'}
                        </Text>
                      </Pressable>
                    </View>
                    {Boolean(currentSerie.tieneParciales) && (
                      <View style={styles.sheetConfigRow}>
                        <View style={styles.sheetStepperContainer}>
                          <Pressable
                            onPress={() =>
                              onToggleRepsParciales(
                                ejIdx,
                                sIdx,
                                Math.max(1, (currentSerie.repsParciales || 3) - 1)
                              )
                            }
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="remove" size={16} color="#FFFFFF" />
                          </Pressable>
                          <Text style={styles.stepperValText}>
                            +{currentSerie.repsParciales || 3}p
                          </Text>
                          <Pressable
                            onPress={() =>
                              onToggleRepsParciales(ejIdx, sIdx, (currentSerie.repsParciales || 3) + 1)
                            }
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="add" size={16} color="#FFFFFF" />
                          </Pressable>
                        </View>
                        <View style={styles.quickChipsRow}>
                          {[1, 2, 3, 4, 5].map((num) => (
                            <Pressable
                              key={num}
                              onPress={() => onToggleRepsParciales(ejIdx, sIdx, num)}
                              style={[
                                styles.quickChip,
                                currentSerie.repsParciales === num && styles.quickChipActivo,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.quickChipText,
                                  currentSerie.repsParciales === num && styles.quickChipTextActivo,
                                ]}
                              >
                                +{num}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>

                  <Pressable
                    onPress={() => {
                      onToggleDropset(ejIdx, sIdx);
                      onCerrar();
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}>
                      <Ionicons name="arrow-down-circle" size={18} color="#38BDF8" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>
                        {currentSerie.esDropset ? 'Desactivar dropset' : 'Activar dropset'}
                      </Text>
                      <Text style={styles.sheetOptionSubtext}>
                        {currentSerie.esDropset
                          ? 'Eliminar series descendentes'
                          : 'Añadir sub-series con -20% peso'}
                      </Text>
                    </View>
                    <Ionicons
                      name={currentSerie.esDropset ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={currentSerie.esDropset ? '#38BDF8' : colores.suave}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onDuplicarSerie(ejIdx, sIdx);
                      onCerrar();
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: colores.primarioSuave }]}>
                      <Ionicons name="copy-outline" size={18} color={colores.primarioHover} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Duplicar serie</Text>
                      <Text style={styles.sheetOptionSubtext}>Crear una serie idéntica debajo</Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onCerrar();
                      onEliminarSerie(ejIdx, sIdx);
                    }}
                    style={[styles.sheetOption, styles.sheetOptionDanger]}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                      <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sheetOptionText, { color: '#EF4444' }]}>
                        Eliminar serie
                      </Text>
                      <Text style={styles.sheetOptionSubtext}>
                        Podrás deshacer durante 6 segundos
                      </Text>
                    </View>
                  </Pressable>
                </View>
              </Pressable>
            );
          })()}

        {sheetActivo.tipo === 'ejercicio_menu' &&
          ejerciciosState[sheetActivo.ejIdx] && (() => {
            const idxMenu = sheetActivo.ejIdx;
            const ej = ejerciciosState[idxMenu];
            const prefMenu = obtenerPreferenciaEjercicio(ej);
            const esCardio = detectarCardio(ej.nombre, ej.esCardio);
            const siguienteEj = ejerciciosState[idxMenu + 1];
            const enSuperserieConSiguiente = Boolean(
              ej.superserieGrupoId &&
                siguienteEj?.superserieGrupoId === ej.superserieGrupoId
            );
            const descansoActual = prefMenu.descansoSegundos;

            return (
              <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
                <View style={styles.sheetHandle} />
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: colores.borde }}>
                    <Text style={styles.sheetTitle}>{ej.nombre}</Text>
                    <Text style={styles.sheetSubtitle}>
                      {ej.series.length}{' '}
                      {esCardio
                        ? ej.series.length === 1
                          ? 'split registrado'
                          : 'splits registrados'
                        : ej.series.length === 1
                        ? 'serie registrada'
                        : 'series registradas'}
                    </Text>
                  </View>

                  {!esCardio && (
                    <>
                      <View style={styles.sheetOption}>
                        <View
                          style={[
                            styles.sheetIconBox,
                            {
                              backgroundColor: ej.esUnilateral
                                ? 'rgba(63, 242, 176, 0.14)'
                                : 'rgba(92, 200, 255, 0.13)',
                            },
                          ]}
                        >
                          <Ionicons
                            name={ej.esUnilateral ? 'hand-left-outline' : 'body-outline'}
                            size={18}
                            color={ej.esUnilateral ? noir.mint : noir.info}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sheetOptionText}>Modalidad</Text>
                          <Text style={styles.sheetOptionSubtext}>
                            {ej.esUnilateral
                              ? 'Lado derecho (D) e izquierdo (I)'
                              : 'Ejecución estándar bilateral'}
                          </Text>
                        </View>
                        <View style={styles.sheetModeSegment}>
                          <Pressable
                            onPress={() => onEstablecerUnilateral(idxMenu, false)}
                            style={[
                              styles.sheetModePill,
                              !ej.esUnilateral && styles.sheetModePillActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.sheetModePillText,
                                !ej.esUnilateral && styles.sheetModePillTextActive,
                              ]}
                            >
                              Bilateral
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => onEstablecerUnilateral(idxMenu, true)}
                            style={[
                              styles.sheetModePill,
                              ej.esUnilateral && styles.sheetModePillActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.sheetModePillText,
                                ej.esUnilateral && styles.sheetModePillTextActive,
                              ]}
                            >
                              Unilateral
                            </Text>
                          </Pressable>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => {
                          onCerrar();
                          onAbrirConfigPlacas(idxMenu);
                        }}
                        style={styles.sheetOption}
                      >
                        <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(179, 148, 255, 0.14)' }]}>
                          <Ionicons name="albums-outline" size={18} color="#B394FF" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sheetOptionText}>Peso por placa</Text>
                          <Text style={styles.sheetOptionSubtext}>
                            Define la equivalencia en kg de cada placa
                          </Text>
                        </View>
                        <View style={styles.sheetPlateBadge}>
                          <Text style={styles.sheetPlateBadgeText}>
                            {prefMenu.kgPorPlaca ? `${prefMenu.kgPorPlaca} kg` : 'Configurar'}
                          </Text>
                        </View>
                      </Pressable>
                    </>
                  )}

                  {/* Descanso preferido por ejercicio */}
                  <View style={styles.sheetConfigBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.13)' }]}>
                        <Ionicons name="timer-outline" size={18} color={noir.info} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>Descanso automático</Text>
                        <Text style={styles.sheetOptionSubtext}>
                          {descansoActual === 0
                            ? 'Desactivado para este ejercicio'
                            : descansoActual
                            ? `${descansoActual}s entre series`
                            : 'Automático según intensidad y tipo'}
                        </Text>
                      </View>
                    </View>
                    <View style={localStyles.restRow}>
                      {OPCIONES_DESCANSO.map((seg) => {
                        const seleccionado = descansoActual === seg;
                        return (
                          <Pressable
                            key={seg}
                            onPress={() => {
                              vibrarBoton(10);
                              onCambiarDescansoEjercicio(idxMenu, seg);
                            }}
                            style={[
                              localStyles.restChip,
                              seleccionado && localStyles.restChipActivo,
                            ]}
                          >
                            <Text
                              style={[
                                localStyles.restChipText,
                                seleccionado && localStyles.restChipTextActivo,
                              ]}
                            >
                              {seg === 0 ? 'Off' : `${seg}s`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Superserie con siguiente ejercicio */}
                  {Boolean(siguienteEj || ej.superserieGrupoId) && (
                    <Pressable
                      onPress={() => {
                        vibrarBoton(12);
                        onToggleSuperserieConSiguiente(idxMenu);
                        onCerrar();
                      }}
                      style={styles.sheetOption}
                    >
                      <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(255, 209, 102, 0.14)' }]}>
                        <Ionicons name="link-outline" size={18} color={noir.champagne} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>
                          {enSuperserieConSiguiente || (!siguienteEj && ej.superserieGrupoId)
                            ? 'Desenlazar superserie'
                            : 'Enlazar en superserie (A1 ↔ A2)'}
                        </Text>
                        <Text style={styles.sheetOptionSubtext} numberOfLines={1}>
                          {enSuperserieConSiguiente || (!siguienteEj && ej.superserieGrupoId)
                            ? 'Volverá a avanzar serie por serie normalmente'
                            : `Alternará automáticamente con ${siguienteEj?.nombre}`}
                        </Text>
                      </View>
                    </Pressable>
                  )}

                  {/* Reordenar lista de ejercicios */}
                  {ejerciciosState.length > 1 && Boolean(onAbrirReordenarLista) && (
                    <Pressable
                      onPress={() => {
                        vibrarBoton(10);
                        onCerrar();
                        onAbrirReordenarLista?.();
                      }}
                      style={styles.sheetOption}
                    >
                      <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.13)' }]}>
                        <Ionicons name="swap-vertical-outline" size={18} color={noir.info} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sheetOptionText}>Reordenar ejercicios</Text>
                        <Text style={styles.sheetOptionSubtext}>
                          Vista vertical con arrastre fluido y flechas rápidas
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                    </Pressable>
                  )}

                  {/* Modo compacto */}
                  <Pressable
                    onPress={() => {
                      vibrarBoton(10);
                      onToggleCompactoHero();
                      onCerrar();
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(63, 242, 176, 0.1)' }]}>
                      <Ionicons
                        name={modoCompactoHero ? 'expand-outline' : 'contract-outline'}
                        size={18}
                        color={noir.mint}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>
                        {modoCompactoHero ? 'Mostrar vista anatómica amplia' : 'Modo compacto (Tabla Pro)'}
                      </Text>
                      <Text style={styles.sheetOptionSubtext}>
                        {modoCompactoHero
                          ? 'Recupera el GIF protagonista grande'
                          : 'Minimiza el GIF para ver más series y teclado'}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onCerrar();
                      onAbrirPrevia(idxMenu);
                    }}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(63, 242, 176, 0.12)' }]}>
                      <Ionicons name="analytics-outline" size={18} color={noir.mint} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Previa</Text>
                      <Text style={styles.sheetOptionSubtext}>Historial completo, récords y evolución</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>

                  <Pressable
                    onPress={() => onAbrirReemplazo(idxMenu)}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.13)' }]}>
                      <Ionicons name="swap-horizontal" size={18} color="#B394FF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Reemplazar</Text>
                      <Text style={styles.sheetOptionSubtext}>
                        Por esta sesión o permanente · biblioteca completa
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      onCerrar();
                      onEliminarEjercicio(idxMenu);
                    }}
                    style={[styles.sheetOption, styles.sheetOptionDanger]}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                      <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sheetOptionText, { color: '#EF4444' }]}>
                        Eliminar Ejercicio
                      </Text>
                      <Text style={styles.sheetOptionSubtext}>
                        Quitar de esta sesión de entrenamiento
                      </Text>
                    </View>
                  </Pressable>
                </ScrollView>
              </Pressable>
            );
          })()}

        {sheetActivo.tipo === 'reemplazo_menu' &&
          ejerciciosState[sheetActivo.ejIdx] && (() => {
            const ejIdx = sheetActivo.ejIdx;
            const ej = ejerciciosState[ejIdx];
            return (
              <Pressable style={styles.sheetContent} onPress={(e) => e.stopPropagation()}>
                <View style={styles.sheetHandle} />
                <View style={{ gap: 10 }}>
                  <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: colores.borde }}>
                    <Text style={styles.sheetTitle}>Reemplazar ejercicio</Text>
                    <Text style={styles.sheetSubtitle} numberOfLines={1}>
                      {ej.nombre} · elige cómo aplicar el cambio
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => onElegirModoReemplazo(ejIdx, 'solo_hoy')}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.13)' }]}>
                      <Ionicons name="today-outline" size={18} color={noir.info} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Solo por esta sesión</Text>
                      <Text style={styles.sheetOptionSubtext}>
                        El nuevo empieza sin series ni reps · podrás deshacerlo
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>
                  <Pressable
                    onPress={() => onElegirModoReemplazo(ejIdx, 'rutina')}
                    style={styles.sheetOption}
                  >
                    <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(179, 148, 255, 0.13)' }]}>
                      <Ionicons name="repeat" size={18} color={noir.lavender} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetOptionText}>Permanente en la rutina</Text>
                      <Text style={styles.sheetOptionSubtext}>
                        Hereda series, reps y peso · se usará en próximos días
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={noir.muted} />
                  </Pressable>
                  <Pressable onPress={onCerrar} style={{ alignSelf: 'center', padding: 10 }}>
                    <Text style={{ color: noir.muted, fontFamily: fuentes.bold, fontSize: 12 }}>
                      Cancelar
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })()}

        {sheetActivo.tipo === 'confirm_permanente' && (
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
                <Ionicons name="repeat" size={20} color="#A855F7" />
              </View>
              <Text style={styles.dialogTitle}>¿Cambiar en la rutina?</Text>
            </View>
            <Text style={styles.dialogText}>
              Se reemplazará{' '}
              <Text style={{ fontFamily: fuentes.bold, color: colores.texto }}>
                &quot;{sheetActivo.data.nombreRutinaOriginal}&quot;
              </Text>{' '}
              por{' '}
              <Text style={{ fontFamily: fuentes.bold, color: colores.primarioHover }}>
                &quot;{sheetActivo.data.nuevoNombre}&quot;
              </Text>{' '}
              en la rutina base.{' '}
              {sheetActivo.data.nombreRutinaOriginal !== sheetActivo.data.nombreOriginal ? (
                <Text>
                  {`El cambio temporal "${sheetActivo.data.nombreOriginal}" desaparecerá de esta sesión.`}
                </Text>
              ) : (
                <Text>El original desaparecerá también de esta sesión y las próximas.</Text>
              )}
            </Text>
            <View style={styles.dialogInheritanceBox}>
              <Ionicons name="git-merge-outline" size={14} color={noir.lavender} />
              <Text style={styles.dialogInheritanceText}>
                Heredará{' '}
                <Text style={styles.dialogInheritanceStrong}>
                  {resumenHerenciaPermanente(sheetActivo.data.ejercicioNuevo)}
                </Text>
                .
              </Text>
            </View>
            <Text style={styles.dialogSubtext}>
              Tendrás 6 segundos para deshacer la acción mediante la barra inferior.
            </Text>
            <View style={styles.dialogActions}>
              <Pressable onPress={onCerrar} style={styles.dialogBtnSecondary}>
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const data = sheetActivo.data;
                  onCerrar();
                  onConfirmarPermanente(data);
                }}
                style={styles.dialogBtnPrimary}
              >
                <Text style={styles.dialogBtnPrimaryText}>Confirmar cambio</Text>
              </Pressable>
            </View>
          </Pressable>
        )}

        {sheetActivo.tipo === 'confirm_eliminar' && (
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.16)' }]}>
                <Ionicons name="trash-outline" size={20} color="#EF4444" />
              </View>
              <Text style={styles.dialogTitle}>Quitar ejercicio de esta sesión</Text>
            </View>
            <Text style={styles.dialogText}>
              <Text style={{ fontFamily: fuentes.bold, color: colores.texto }}>
                &quot;{sheetActivo.data.nombre}&quot;
              </Text>
              {'\n'}
              {sheetActivo.data.mensaje}
            </Text>
            <Text style={styles.dialogSubtext}>
              Tendrás 6 segundos para deshacer mediante la barra inferior.
            </Text>
            <View style={styles.dialogActions}>
              <Pressable onPress={onCerrar} style={styles.dialogBtnSecondary}>
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const data = sheetActivo.data;
                  onCerrar();
                  onConfirmarEliminar(data);
                }}
                style={styles.dialogBtnDanger}
              >
                <Text style={styles.dialogBtnDangerText}>Quitar ejercicio</Text>
              </Pressable>
            </View>
          </Pressable>
        )}

        {sheetActivo.tipo === 'confirm_duplicado' && (
          <Pressable style={styles.dialogCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.dialogHeader}>
              <View style={[styles.sheetIconBox, { backgroundColor: 'rgba(92, 200, 255, 0.15)' }]}>
                <Ionicons name="add-circle-outline" size={20} color={noir.info} />
              </View>
              <Text style={styles.dialogTitle}>Ejercicio ya presente</Text>
            </View>
            <Text style={styles.dialogText}>
              &quot;{sheetActivo.data.nombre}&quot; ya aparece en esta sesión. ¿Quieres añadirlo como segundo bloque?
            </Text>
            <View style={styles.dialogActions}>
              <Pressable onPress={onCerrar} style={styles.dialogBtnSecondary}>
                <Text style={styles.dialogBtnSecondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const data = sheetActivo.data;
                  onCerrar();
                  onConfirmarDuplicado(data);
                }}
                style={styles.dialogBtnPrimary}
              >
                <Text style={styles.dialogBtnPrimaryText}>Añadir bloque</Text>
              </Pressable>
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const localStyles = StyleSheet.create({
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  restChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restChipActivo: {
    backgroundColor: 'rgba(92, 200, 255, 0.16)',
    borderColor: noir.info,
  },
  restChipText: {
    color: noir.muted,
    fontFamily: fuentes.bold,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  restChipTextActivo: {
    color: noir.info,
  },
});
