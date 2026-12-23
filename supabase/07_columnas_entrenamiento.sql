-- ============================================================================
-- RUTINIA · COLUMNAS DE PERSISTENCIA DE ENTRENAMIENTO EN VIVO Y ORDEN
-- ============================================================================
-- Migración idempotente para garantizar que `ejercicios_registro` y
-- `ejercicios_rutina` cuenten con todas las columnas enriquecidas de series,
-- unilateralidad, orden y sustituciones.
-- ============================================================================

ALTER TABLE public.ejercicios_rutina
  ADD COLUMN IF NOT EXISTS detalles_json TEXT NULL,
  ADD COLUMN IF NOT EXISTS orden INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.ejercicios_registro
  ADD COLUMN IF NOT EXISTS orden INTEGER NULL,
  ADD COLUMN IF NOT EXISTS detalles_json TEXT NULL,
  ADD COLUMN IF NOT EXISTS ejercicio_nombre TEXT NULL,
  ADD COLUMN IF NOT EXISTS reps_parciales INTEGER NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS drops JSONB NULL,
  ADD COLUMN IF NOT EXISTS sustituye_a_nombre TEXT NULL,
  ADD COLUMN IF NOT EXISTS sustituye_a_ejercicio_id UUID NULL,
  ADD COLUMN IF NOT EXISTS sustitucion_alcance TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_ejercicios_registro_orden
  ON public.ejercicios_registro(registro_id, orden);
