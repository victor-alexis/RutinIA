import { escribirLocal, leerLocal } from './almacenamientoLocal';

/**
 * Preferencias de interfaz y flujo del panel de entrenamiento.
 * Se persisten bajo el prefijo `pref_` para sobrevivir limpiezas de caché.
 */
export interface PreferenciasEntrenamientoUI {
  modoCompactoHero: boolean;
  descansoAutoActivo: boolean;
  descansoDefaultSegundos: number;
  autoAvanceEjercicio: boolean;
  autoRellenoPrevia: boolean;
}

const CLAVE_PREFERENCIAS_UI = 'pref_entrenamiento_ui_v1';

export const PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO: PreferenciasEntrenamientoUI = {
  modoCompactoHero: false,
  descansoAutoActivo: true,
  descansoDefaultSegundos: 90,
  autoAvanceEjercicio: true,
  autoRellenoPrevia: true,
};

function normalizarPreferencias(
  parcial?: Partial<PreferenciasEntrenamientoUI> | null
): PreferenciasEntrenamientoUI {
  const defaultSeg = Number(parcial?.descansoDefaultSegundos);
  const descansoDefaultSegundos =
    Number.isFinite(defaultSeg) && defaultSeg >= 15 && defaultSeg <= 600
      ? Math.round(defaultSeg)
      : PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO.descansoDefaultSegundos;

  return {
    modoCompactoHero:
      typeof parcial?.modoCompactoHero === 'boolean'
        ? parcial.modoCompactoHero
        : PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO.modoCompactoHero,
    descansoAutoActivo:
      typeof parcial?.descansoAutoActivo === 'boolean'
        ? parcial.descansoAutoActivo
        : PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO.descansoAutoActivo,
    descansoDefaultSegundos,
    autoAvanceEjercicio:
      typeof parcial?.autoAvanceEjercicio === 'boolean'
        ? parcial.autoAvanceEjercicio
        : PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO.autoAvanceEjercicio,
    autoRellenoPrevia:
      typeof parcial?.autoRellenoPrevia === 'boolean'
        ? parcial.autoRellenoPrevia
        : PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO.autoRellenoPrevia,
  };
}

export async function leerPreferenciasEntrenamientoUI(): Promise<PreferenciasEntrenamientoUI> {
  const raw = await leerLocal(CLAVE_PREFERENCIAS_UI);
  if (!raw) return { ...PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO };
  try {
    const parsed = JSON.parse(raw) as Partial<PreferenciasEntrenamientoUI>;
    return normalizarPreferencias(parsed);
  } catch {
    return { ...PREFERENCIAS_ENTRENAMIENTO_UI_DEFECTO };
  }
}

export async function guardarPreferenciasEntrenamientoUI(
  patch: Partial<PreferenciasEntrenamientoUI>
): Promise<PreferenciasEntrenamientoUI> {
  const actuales = await leerPreferenciasEntrenamientoUI();
  const actualizadas = normalizarPreferencias({ ...actuales, ...patch });
  await escribirLocal(CLAVE_PREFERENCIAS_UI, JSON.stringify(actualizadas));
  return actualizadas;
}
