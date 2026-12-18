// Pruebas de utilidades TypeScript sin configurar un entorno móvil.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  mod._compile(compiled, filename);
};

const {
  esNombreCardio, parsearTiempoAMinutos, intensidadANivelNumerico,
  calcularCargaCardioSplit, resolverMedidasCardio,
} = require('../src/utilidades/cardio.ts');
const { parsearEjercicioInfo } = require('../src/utilidades/ejercicios.ts');

test('distingue cardio de ejercicios de fuerza', () => {
  assert.equal(esNombreCardio('Caminadora inclinada'), true);
  assert.equal(esNombreCardio('Remo con barra'), false);
});

test('convierte duración e intensidad para calcular carga por split', () => {
  assert.equal(parsearTiempoAMinutos('15:30'), 15.5);
  assert.equal(intensidadANivelNumerico('Z3'), 6);
  assert.equal(calcularCargaCardioSplit(10, 'Z3'), 30);
  assert.equal(calcularCargaCardioSplit(10, ''), 0);
});

test('calcula distancia y velocidad a partir de medidas compatibles', () => {
  assert.deepEqual(resolverMedidasCardio({ tiempoMin: 30, velocidad: 0, distancia: 5 }), {
    velocidad: 10, distancia: 5,
  });
  assert.deepEqual(resolverMedidasCardio({ tiempoMin: 30, velocidad: 0, distancia: 0, ritmo: '6:00' }), {
    velocidad: 10, distancia: 5,
  });
  assert.deepEqual(resolverMedidasCardio({ tiempoMin: 0, velocidad: 0, distancia: 5 }), {
    velocidad: 0, distancia: 5,
  });
});

test('recupera splits cardio del registro y sus metadatos', () => {
  const parsed = parsearEjercicioInfo({
    nombre: 'Caminadora (1ª: 15:30 8km/h Z2 ✓ • 2ª: 5m 10km/h Z4 ✓)',
    series: 2,
    completado: true,
    detalles_json: JSON.stringify([
      { esCardio: true, tiempo: '15:30', velocidad: '8', intensidad: 'Z2' },
      { esCardio: true, tiempo: '5', velocidad: '10', intensidad: 'Z4' },
    ]),
  });
  assert.equal(parsed.esCardio, true);
  assert.equal(parsed.detallesSets[0].tiempoCardio, '15:30');
  assert.equal(parsed.detallesSets[1].intensidad, 'Z4');
});
