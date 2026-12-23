import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { fuentes, noir } from '../../constantes/colores';
import { useLayout } from '../../hooks/useLayout';
import { vibrarBoton } from '../../utilidades/hapticos';
import { BotonMetalLiquido } from '../efectos/BotonMetalLiquido';
import {
  CATEGORIAS_EQUIPAMIENTO,
  GRUPOS_MUSCULARES,
  LISTA_EQUIPAMIENTOS,
  REGIONES_MUSCULARES,
  OrdenBiblioteca,
  colorDeGrupo,
} from '../../servicios/bibliotecaEjercicios';

type IoniconName = keyof typeof Ionicons.glyphMap;

export interface FiltrosBibliotecaState {
  grupos: string[];
  equipos: string[];
  soloFavoritos: boolean;
  orden: OrdenBiblioteca;
}

export const FILTROS_BIBLIOTECA_INICIALES: FiltrosBibliotecaState = {
  grupos: [],
  equipos: [],
  soloFavoritos: false,
  orden: 'inteligente',
};

interface Props {
  visible: boolean;
  filtros: FiltrosBibliotecaState;
  conteosGrupos?: Record<string, number>;
  conteosEquipos?: Record<string, number>;
  onClose: () => void;
  onAplicar: (filtros: FiltrosBibliotecaState) => void;
}

const META_GRUPO = new Map(GRUPOS_MUSCULARES.map((grupo) => [grupo.id, grupo]));
const META_EQUIPO = new Map(LISTA_EQUIPAMIENTOS.map((equipo) => [equipo.id, equipo]));

const ICONO_EQUIPO: Record<string, IoniconName> = {
  dumbbell: 'fitness-outline',
  barbell: 'barbell-outline',
  cable: 'git-network-outline',
  lever: 'cog-outline',
  smith: 'construct-outline',
  bodyweight: 'body-outline',
  band: 'link-outline',
  kettlebell: 'ellipse-outline',
  'ez-bar': 'remove-outline',
};

function alternar(lista: string[], valor: string): string[] {
  return lista.includes(valor)
    ? lista.filter((item) => item !== valor)
    : [...lista, valor];
}

/** Activa todo un bloque (zona o categoría) o lo quita si ya estaba completo. */
function alternarBloque(lista: string[], valores: string[]): string[] {
  const todosActivos = valores.length > 0 && valores.every((valor) => lista.includes(valor));
  if (todosActivos) {
    return lista.filter((valor) => !valores.includes(valor));
  }
  return Array.from(new Set([...lista, ...valores]));
}

export default function FiltrosBibliotecaSheet({ visible, ...props }: Props) {
  if (!visible) return null;
  return <FiltrosBibliotecaContenido {...props} />;
}

function FiltrosBibliotecaContenido({
  filtros,
  conteosGrupos = {},
  conteosEquipos = {},
  onClose,
  onAplicar,
}: Omit<Props, 'visible'>) {
  const { isTablet, contentMaxWidth, barBottomPadding } = useLayout();
  const [borrador, setBorrador] = useState<FiltrosBibliotecaState>(filtros);

  const activos = borrador.grupos.length + borrador.equipos.length;

  const limpiarGrupos = () => {
    vibrarBoton(8);
    setBorrador((prev) => ({ ...prev, grupos: [] }));
  };

  const limpiarEquipos = () => {
    vibrarBoton(8);
    setBorrador((prev) => ({ ...prev, equipos: [] }));
  };

  const alternarGrupo = (grupoId: string) => {
    vibrarBoton(8);
    setBorrador((prev) => ({
      ...prev,
      grupos: alternar(prev.grupos, grupoId),
    }));
  };

  const alternarEquipo = (equipoId: string) => {
    vibrarBoton(8);
    setBorrador((prev) => ({
      ...prev,
      equipos: alternar(prev.equipos, equipoId),
    }));
  };

  const alternarRegion = (grupos: string[]) => {
    vibrarBoton(10);
    setBorrador((prev) => ({
      ...prev,
      grupos: alternarBloque(prev.grupos, grupos),
    }));
  };

  const alternarCategoriaEquipo = (equipos: string[]) => {
    vibrarBoton(10);
    setBorrador((prev) => ({
      ...prev,
      equipos: alternarBloque(prev.equipos, equipos),
    }));
  };

  const reiniciar = () => {
    vibrarBoton(10);
    setBorrador({ ...FILTROS_BIBLIOTECA_INICIALES });
  };

  return (
    <View style={styles.overlay}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Cerrar filtros"
      />

      <View
        style={[
          styles.sheet,
          isTablet && { maxWidth: contentMaxWidth || 620, alignSelf: 'center' },
          { paddingBottom: Math.max(barBottomPadding, 14) },
        ]}
      >
        <LinearGradient
          colors={[
            'rgba(92, 200, 255, 0.12)',
            'rgba(92, 200, 255, 0.035)',
            'rgba(10, 12, 18, 0)',
          ]}
          start={{ x: 0.05, y: 0 }}
          end={{ x: 0.95, y: 1 }}
          style={styles.sheetGlow}
        />

        <View style={styles.handle} />

        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <LinearGradient
              colors={['rgba(92, 200, 255, 0.24)', 'rgba(92, 200, 255, 0.06)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerIconInner}
            >
              <Ionicons name="options-outline" size={18} color={noir.info} />
            </LinearGradient>
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.kickerRow}>
              <Ionicons name="sparkles" size={10} color={noir.champagne} />
              <Text style={styles.kicker}>FILTROS INTELIGENTES</Text>
              {activos > 0 ? (
                <View style={styles.kickerBadge}>
                  <Text style={styles.kickerBadgeText}>{activos}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.title}>Afina tu biblioteca</Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              Combina músculos, equipamiento y tu historial.
            </Text>
          </View>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && { opacity: 0.72, transform: [{ scale: 0.94 }] },
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cerrar filtros"
          >
            <Ionicons name="close" size={19} color={noir.platinum} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.sheetScroll}
          contentContainerStyle={styles.scrollContent}
        >
          {/* GRUPO MUSCULAR — organizado por zonas anatómicas */}
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sectionTitle}>GRUPO MUSCULAR</Text>
                <Text style={styles.sectionHint} numberOfLines={1}>
                  {borrador.grupos.length > 0
                    ? `${borrador.grupos.length} ${
                        borrador.grupos.length === 1
                          ? 'grupo seleccionado'
                          : 'grupos seleccionados'
                      }`
                    : 'Explora por zonas del cuerpo'}
                </Text>
              </View>

              <Pressable
                onPress={limpiarGrupos}
                style={({ pressed }) => [
                  styles.allPill,
                  borrador.grupos.length === 0 && styles.allPillActiva,
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: borrador.grupos.length === 0 }}
                accessibilityLabel="Seleccionar todos los grupos musculares"
              >
                {borrador.grupos.length === 0 ? (
                  <Ionicons name="checkmark" size={11} color={noir.info} />
                ) : null}
                <Text
                  style={[
                    styles.allPillText,
                    borrador.grupos.length === 0 && styles.allPillTextActiva,
                  ]}
                >
                  Todos
                </Text>
              </Pressable>
            </View>

            <View style={styles.zoneList}>
              {REGIONES_MUSCULARES.map((region) => {
                const seleccionados = region.grupos.filter((id) =>
                  borrador.grupos.includes(id)
                ).length;
                const todaLaZona =
                  seleccionados > 0 && seleccionados === region.grupos.length;

                return (
                  <View key={region.id} style={styles.zoneCard}>
                    <View style={styles.zoneHeader}>
                      <View
                        style={[
                          styles.zoneIcon,
                          {
                            backgroundColor: `${region.color}16`,
                            borderColor: `${region.color}30`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={region.icono as IoniconName}
                          size={12}
                          color={region.color}
                        />
                      </View>

                      <Text style={styles.zoneTitle} numberOfLines={1}>
                        {region.nombre}
                      </Text>

                      {seleccionados > 0 ? (
                        <Text style={[styles.zoneCount, { color: region.color }]}>
                          {seleccionados}/{region.grupos.length}
                        </Text>
                      ) : null}

                      <View style={{ flex: 1 }} />

                      <Pressable
                        onPress={() => alternarRegion(region.grupos)}
                        style={({ pressed }) => [
                          styles.zoneAction,
                          {
                            borderColor: todaLaZona
                              ? 'rgba(255, 255, 255, 0.08)'
                              : `${region.color}38`,
                            backgroundColor: todaLaZona
                              ? 'rgba(255, 255, 255, 0.03)'
                              : `${region.color}12`,
                          },
                          pressed && { opacity: 0.7 },
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={
                          todaLaZona
                            ? `Quitar todos los grupos de ${region.nombre}`
                            : `Seleccionar todos los grupos de ${region.nombre}`
                        }
                      >
                        <Ionicons
                          name={todaLaZona ? 'close-outline' : 'checkmark-done-outline'}
                          size={11}
                          color={todaLaZona ? noir.muted : region.color}
                        />
                        <Text
                          style={[
                            styles.zoneActionText,
                            { color: todaLaZona ? noir.muted : region.color },
                          ]}
                        >
                          {todaLaZona ? 'Quitar' : 'Todo'}
                        </Text>
                      </Pressable>
                    </View>

                    <View style={styles.chipsWrap}>
                      {region.grupos.map((grupoId) => {
                        const grupo = META_GRUPO.get(grupoId);
                        if (!grupo) return null;

                        const activo = borrador.grupos.includes(grupoId);
                        const color = colorDeGrupo(grupoId);

                        return (
                          <Pressable
                            key={grupoId}
                            onPress={() => alternarGrupo(grupoId)}
                            style={({ pressed }) => [
                              styles.chip,
                              activo && {
                                backgroundColor: `${color}1C`,
                                borderColor: `${color}66`,
                              },
                              pressed && { opacity: 0.8 },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={activo ? { selected: true } : {}}
                            accessibilityLabel={`Grupo muscular: ${grupo.nombre}`}
                          >
                            <View
                              style={[
                                styles.chipDot,
                                { backgroundColor: color, opacity: activo ? 1 : 0.75 },
                              ]}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                activo && { color, fontFamily: fuentes.bold },
                              ]}
                            >
                              {grupo.nombre}
                            </Text>
                            {conteosGrupos[grupoId] ? (
                              <Text
                                style={[
                                  styles.chipCount,
                                  activo && { color, opacity: 0.9 },
                                ]}
                              >
                                {conteosGrupos[grupoId]}
                              </Text>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* EQUIPAMIENTO — agrupado por tipo de material */}
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sectionTitle}>EQUIPAMIENTO</Text>
                <Text style={styles.sectionHint} numberOfLines={1}>
                  {borrador.equipos.length > 0
                    ? `${borrador.equipos.length} ${
                        borrador.equipos.length === 1
                          ? 'equipo seleccionado'
                          : 'equipos seleccionados'
                      }`
                    : 'Filtra por tipo de material'}
                </Text>
              </View>

              <Pressable
                onPress={limpiarEquipos}
                style={({ pressed }) => [
                  styles.allPill,
                  borrador.equipos.length === 0 && styles.allPillActiva,
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: borrador.equipos.length === 0 }}
                accessibilityLabel="Seleccionar todo el equipamiento"
              >
                {borrador.equipos.length === 0 ? (
                  <Ionicons name="checkmark" size={11} color={noir.info} />
                ) : null}
                <Text
                  style={[
                    styles.allPillText,
                    borrador.equipos.length === 0 && styles.allPillTextActiva,
                  ]}
                >
                  Todos
                </Text>
              </Pressable>
            </View>

            <View style={styles.zoneList}>
              {CATEGORIAS_EQUIPAMIENTO.map((categoria) => {
                const seleccionados = categoria.equipos.filter((id) =>
                  borrador.equipos.includes(id)
                ).length;
                const todaCategoria =
                  seleccionados > 0 && seleccionados === categoria.equipos.length;

                return (
                  <View key={categoria.id} style={styles.zoneCard}>
                    <View style={styles.zoneHeader}>
                      <View
                        style={[
                          styles.zoneIcon,
                          {
                            backgroundColor: `${categoria.color}16`,
                            borderColor: `${categoria.color}30`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={categoria.icono as IoniconName}
                          size={12}
                          color={categoria.color}
                        />
                      </View>

                      <Text style={styles.zoneTitle} numberOfLines={1}>
                        {categoria.nombre}
                      </Text>

                      {seleccionados > 0 ? (
                        <Text style={[styles.zoneCount, { color: categoria.color }]}>
                          {seleccionados}/{categoria.equipos.length}
                        </Text>
                      ) : null}

                      <View style={{ flex: 1 }} />

                      <Pressable
                        onPress={() => alternarCategoriaEquipo(categoria.equipos)}
                        style={({ pressed }) => [
                          styles.zoneAction,
                          {
                            borderColor: todaCategoria
                              ? 'rgba(255, 255, 255, 0.08)'
                              : `${categoria.color}38`,
                            backgroundColor: todaCategoria
                              ? 'rgba(255, 255, 255, 0.03)'
                              : `${categoria.color}12`,
                          },
                          pressed && { opacity: 0.7 },
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={
                          todaCategoria
                            ? `Quitar todos los equipos de ${categoria.nombre}`
                            : `Seleccionar todos los equipos de ${categoria.nombre}`
                        }
                      >
                        <Ionicons
                          name={todaCategoria ? 'close-outline' : 'checkmark-done-outline'}
                          size={11}
                          color={todaCategoria ? noir.muted : categoria.color}
                        />
                        <Text
                          style={[
                            styles.zoneActionText,
                            { color: todaCategoria ? noir.muted : categoria.color },
                          ]}
                        >
                          {todaCategoria ? 'Quitar' : 'Todo'}
                        </Text>
                      </Pressable>
                    </View>

                    <View style={styles.chipsWrap}>
                      {categoria.equipos.map((equipoId) => {
                        const equipo = META_EQUIPO.get(equipoId);
                        if (!equipo) return null;

                        const activo = borrador.equipos.includes(equipoId);
                        const color = categoria.color;
                        const icono = ICONO_EQUIPO[equipoId] || 'fitness-outline';

                        return (
                          <Pressable
                            key={equipoId}
                            onPress={() => alternarEquipo(equipoId)}
                            style={({ pressed }) => [
                              styles.chip,
                              activo && {
                                backgroundColor: `${color}1C`,
                                borderColor: `${color}66`,
                              },
                              pressed && { opacity: 0.8 },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={activo ? { selected: true } : {}}
                            accessibilityLabel={`Equipamiento: ${equipo.nombre}`}
                          >
                            <Ionicons
                              name={icono}
                              size={12}
                              color={activo ? color : noir.muted}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                activo && { color, fontFamily: fuentes.bold },
                              ]}
                            >
                              {equipo.nombre}
                            </Text>
                            {conteosEquipos[equipoId] ? (
                              <Text
                                style={[
                                  styles.chipCount,
                                  activo && { color, opacity: 0.9 },
                                ]}
                              >
                                {conteosEquipos[equipoId]}
                              </Text>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Nota inteligente */}
          <LinearGradient
            colors={['rgba(255, 209, 102, 0.075)', 'rgba(255, 209, 102, 0.018)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.smartNote}
          >
            <View style={styles.smartNoteIcon}>
              <Ionicons name="sparkles" size={12} color={noir.champagne} />
            </View>
            <Text style={styles.smartNoteText}>
              La búsqueda entiende «polea» o «cable», «pecho» o «pectoral», y
              prioriza tus grupos favoritos.
            </Text>
          </LinearGradient>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={reiniciar}
            style={({ pressed }) => [
              styles.resetBtn,
              pressed && { opacity: 0.78, transform: [{ scale: 0.98 }] },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Restablecer filtros"
          >
            <Ionicons name="refresh-outline" size={15} color={noir.muted} />
            <Text style={styles.resetText}>Restablecer</Text>
          </Pressable>

          <View style={styles.applyWrap}>
            <BotonMetalLiquido
              titulo={activos > 0 ? `Aplicar · ${activos}` : 'Aplicar'}
              icon={<Ionicons name="checkmark" size={15} color="#FFFFFF" />}
              onPress={() => onAplicar(borrador)}
              height={48}
              borderWidth={3.5}
              tamano="compacto"
              accessibilityLabel={
                activos > 0
                  ? `Aplicar ${activos} ${activos === 1 ? 'filtro' : 'filtros'}`
                  : 'Aplicar filtros'
              }
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 3, 6, 0.8)',
    justifyContent: 'flex-end',
    zIndex: 70,
  },
  sheet: {
    width: '100%',
    maxHeight: '92%',
    backgroundColor: '#0A0C12',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  sheetGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.26)',
  },
  headerIconInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kicker: {
    color: noir.info,
    fontSize: 8.5,
    fontFamily: fuentes.bold,
    letterSpacing: 0.95,
  },
  kickerBadge: {
    minWidth: 18,
    height: 16,
    paddingHorizontal: 5,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(92, 200, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 255, 0.3)',
  },
  kickerBadgeText: {
    color: '#CDEEFF',
    fontSize: 8,
    fontFamily: fuentes.bold,
    fontVariant: ['tabular-nums'],
  },
  title: {
    color: noir.text,
    fontSize: 19,
    fontFamily: fuentes.black,
    letterSpacing: -0.4,
    marginTop: 2,
  },
  subtitle: {
    color: noir.muted,
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: fuentes.regular,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  sheetScroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 14,
    gap: 16,
  },
  section: {
    gap: 9,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 1,
  },
  sectionTitle: {
    color: noir.platinum,
    fontSize: 9.5,
    fontFamily: fuentes.bold,
    letterSpacing: 0.9,
  },
  sectionHint: {
    color: noir.muted2,
    fontSize: 9,
    fontFamily: fuentes.regular,
    marginTop: 2,
  },
  allPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.075)',
  },
  allPillActiva: {
    backgroundColor: 'rgba(92, 200, 255, 0.11)',
    borderColor: 'rgba(92, 200, 255, 0.35)',
  },
  allPillText: {
    color: noir.muted,
    fontSize: 9,
    fontFamily: fuentes.bold,
  },
  allPillTextActiva: {
    color: '#CDEEFF',
  },
  zoneList: {
    gap: 8,
  },
  zoneCard: {
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.022)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    paddingHorizontal: 9,
    paddingTop: 8,
    paddingBottom: 9,
    gap: 8,
  },
  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
  zoneIcon: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  zoneTitle: {
    flexShrink: 1,
    color: noir.platinum,
    fontSize: 9,
    fontFamily: fuentes.bold,
    letterSpacing: 0.65,
    textTransform: 'uppercase',
  },
  zoneCount: {
    fontSize: 8.5,
    fontFamily: fuentes.bold,
    fontVariant: ['tabular-nums'],
  },
  zoneAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  zoneActionText: {
    fontSize: 8.2,
    fontFamily: fuentes.bold,
    letterSpacing: 0.1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.065)',
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipText: {
    color: noir.muted,
    fontSize: 10,
    fontFamily: fuentes.medium,
  },
  chipCount: {
    color: noir.muted2,
    fontSize: 8.2,
    fontFamily: fuentes.bold,
    fontVariant: ['tabular-nums'],
  },
  smartNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.16)',
  },
  smartNoteIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.2)',
  },
  smartNoteText: {
    flex: 1,
    color: '#D4C59C',
    fontSize: 9.5,
    lineHeight: 13.5,
    fontFamily: fuentes.regular,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.07)',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  resetText: {
    color: noir.platinum,
    fontSize: 10.5,
    fontFamily: fuentes.bold,
  },
  applyWrap: {
    flex: 1,
    minWidth: 0,
  },
});
