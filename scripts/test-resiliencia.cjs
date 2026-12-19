// Ejecutar con node --test scripts/test-resiliencia.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename);
};

const { crearFetchConLimite } = require('../src/utilidades/red.ts');
const { emitirCambioDatos, obtenerRevisionDatos, subscribirCambioDatos } = require('../src/utilidades/sincronizacion.ts');
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const peticionCancelable = (_entrada, opciones) => new Promise((_resolve, reject) => {
  if (opciones.signal.aborted) reject(new Error('Cancelada'));
  else opciones.signal.addEventListener('abort', () => reject(new Error('Cancelada')), { once: true });
});

test('una petición lenta termina con un error comprensible', async () => {
  await assert.rejects(crearFetchConLimite(10, peticionCancelable)('https://example.com'), /tardó demasiado/);
});

test('respeta la cancelación del consumidor', async () => {
  const control = new AbortController();
  const peticion = crearFetchConLimite(1000, peticionCancelable)('https://example.com', { signal: control.signal });
  control.abort();
  await assert.rejects(peticion, /Cancelada/);
});

test('agrupa avisos y conserva la revisión más reciente', async () => {
  let avisos = 0;
  const cancelar = subscribirCambioDatos(() => { avisos += 1; });
  const antes = obtenerRevisionDatos();
  emitirCambioDatos();
  emitirCambioDatos();
  assert.equal(obtenerRevisionDatos(), antes + 2);
  await esperar(130);
  assert.equal(avisos, 1);
  cancelar();
});
