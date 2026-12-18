// Ejecutar con node --test scripts/test-actividad.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  mod._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename);
};

const { calcularActividad } = require('../src/utilidades/actividad.ts');
const datos = {
  planActivo: { id: 'A' },
  rutinasPlan: [0, 2, 2, 4, 6].map((dia_sugerido) => ({ dia_sugerido })),
  entrenamientos: [
    { id: '1', fecha: '2026-12-14', plan_id: 'A' },
    { id: '2', fecha: '2026-12-14', plan_id: 'B' },
    { id: '3', fecha: '2026-12-16', plan_id: 'B' },
    { id: '4', fecha: '2026-12-18', plan_id: 'A' },
    { id: '5', fecha: '2026-12-21', plan_id: 'A' },
  ],
};

test('cuenta días únicos y sesiones hasta la fecha seleccionada', () => {
  const r = calcularActividad(datos, new Date(2026, 11, 16));
  assert.equal(r.diasSemana, 2);
  assert.equal(r.entrenamientos.length, 3);
  assert.equal(r.totalPlan, 1);
  assert.deepEqual(r.pendientes, ['2026-12-16', '2026-12-18', '2026-12-20']);
});

test('un entrenamiento de otro plan no cumple un día del plan activo', () => {
  const r = calcularActividad(datos, new Date(2026, 11, 18));
  assert.equal(r.diasSemana, 3);
  assert.equal(r.totalPlan, 2);
  assert.deepEqual(r.pendientes, ['2026-12-20']);
  assert.deepEqual(r.omitidos, ['2026-12-16']);
});

test('cambia de semana y conserva el acumulado', () => {
  const r = calcularActividad(datos, new Date(2026, 11, 21));
  assert.equal(r.diasSemana, 1);
  assert.equal(r.totalPlan, 3);
  assert.equal(r.entrenamientos.length, 5);
  assert.deepEqual(r.pendientes, ['2026-12-23', '2026-12-25', '2026-12-27']);
});

test('sin plan no genera días pendientes', () => {
  const r = calcularActividad(null, new Date(2026, 11, 18));
  assert.equal(r.diasSemana, 0);
  assert.equal(r.totalPlan, 0);
  assert.deepEqual(r.pendientes, []);
});
