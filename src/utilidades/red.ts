/** Limita la espera de red y respeta la cancelación solicitada por el consumidor. */
export function crearFetchConLimite(limiteMs = 25000, ejecutar: typeof fetch = fetch): typeof fetch {
  return async (entrada, opciones) => {
    const controlador = new AbortController();
    const señal = opciones?.signal ?? (typeof Request !== 'undefined' && entrada instanceof Request ? entrada.signal : undefined);
    if (señal?.aborted) controlador.abort();
    const cancelar = () => controlador.abort();
    señal?.addEventListener('abort', cancelar);
    let agotado = false;
    const temporizador = setTimeout(() => {
      agotado = true;
      controlador.abort();
    }, limiteMs);
    try {
      return await ejecutar(entrada, { ...opciones, signal: controlador.signal });
    } catch (error) {
      if (agotado) throw new Error('La conexión tardó demasiado. Comprueba tu conexión y verifica el estado antes de repetir el guardado.');
      throw error;
    } finally {
      clearTimeout(temporizador);
      señal?.removeEventListener('abort', cancelar);
    }
  };
}

export const fetchConLimite = crearFetchConLimite();
