/**
 * Utilidades para parsear y formatear ejercicios y series de Rutinia
 * Soporta ejercicios Estándar (bilaterales), Unilaterales (Brazo/Pierna Derecho D vs Izquierdo I) y Cardio (splits de tiempo, velocidad, distancia e intensidad),
 * así como Reps Parciales (+3p), Dropsets (→ kg r ↓) y Sustituciones (↔ Sustituye a...).
 */
import { esEjercicioCardio, esNombreCardio } from './cardio';

interface DropDetalleParsed {
  orden: number;
  kg: string;
  reps: string;
  rir?: string;
}

interface SetDetalleParsed {
  setNum: number;
  resumen: string;
  completado: boolean;
  pesoD?: string;
  placasD?: string;
  repsD?: string;
  pesoI?: string;
  placasI?: string;
  repsI?: string;
  rir?: string;
  nota?: string;
  repsParciales?: number;
  tieneParciales?: boolean;
  esDropset?: boolean;
  esRestPause?: boolean;
  drops?: DropDetalleParsed[];
  estado?: 'normal' | 'fallo' | 'no_hecha';
  tipo?: 'normal' | 'calentamiento' | 'fallo' | 'intervalo';
  repsMin?: number;
  repsMax?: number;
  esCardio?: boolean;
  tiempoCardio?: string;
  velocidad?: string;
  distancia?: string;
  ritmo?: string;
  nivelCardio?: string;
  intensidad?: string;
}

export interface InfoEjercicioParsed {
  nombreLimpio: string;
  esUnilateral: boolean;
  esCardio: boolean;
  resumenVisual: string | null;
  totalSeries: number;
  seriesCompletadas: number;
  tieneDatosReales: boolean;
  detallesSets: SetDetalleParsed[];
  tieneParciales: boolean;
  tieneDropset: boolean;
  sustituyeANombre: string | null;
}

/**
 * Distingue un bloque final "(1ª: 20k 10r ✓ • 2ª: ...)" de un calificador
 * legítimo en el nombre del ejercicio como "(unilateral)" o "(a una mano)".
 */
function extraerResumenFinalSeries(texto: string): {
  baseSinResumen: string;
  resumenRaw: string | null;
} {
  const matchFinal = texto.match(/\s*\(([^()]+)\)\s*$/);
  if (!matchFinal || !matchFinal[1]) {
    return { baseSinResumen: texto.trim(), resumenRaw: null };
  }
  const candidato = matchFinal[1].trim();
  const pareceResumenSeries =
    /^\d+ª:/i.test(candidato) ||
    candidato.includes('•') ||
    candidato.includes('✓') ||
    /\[(?:NH|no_hecha|omitida|F|fallo|W|calentamiento|INT|intervalo|RP|OBJ:)/i.test(candidato) ||
    /\bD\s+[^|]*\|\s*I\b/i.test(candidato) ||
    /(?:^|\s)\d+(?:[.,]\d+)?(?:k|pl|km\/h|km|m)(?=\s|$)/i.test(candidato) ||
    /(?:^|\s)\d+(?:[-–]\d+)?r(?:\+\d+p)?(?=\s|$)/i.test(candidato) ||
    /(?:^|\s)\d+\+\d+p(?=\s|$)/i.test(candidato) ||
    /\bRIR\s*\d/i.test(candidato) ||
    /\b(?:Z[1-5]|RPE\d)/i.test(candidato);

  if (!pareceResumenSeries) {
    return { baseSinResumen: texto.trim(), resumenRaw: null };
  }

  return {
    baseSinResumen: texto.slice(0, matchFinal.index).trim(),
    resumenRaw: candidato,
  };
}

function parsearLadoUnilateral(fragmento: string): {
  peso?: string;
  placas?: string;
  reps?: string;
  parciales?: number;
} {
  const limpio = fragmento.replace(/^[DI]\b\s*:?\s*/i, '').trim();
  const mKg = limpio.match(/(?:^|\s)(\d+(?:[.,]\d+)?)k(?=\s|$)/i);
  const mPl = limpio.match(/(?:^|\s)(\d+)pl(?=\s|$)/i);
  const mRepsParcial = limpio.match(/(?:^|\s)(\d+)r?\+(\d+)p(?=\s|$)/i);
  const mReps = limpio.match(/(?:^|\s)(\d+(?:[-–]\d+)?)r(?=\s|$)/i);
  return {
    peso: mKg ? mKg[1].replace(',', '.') : undefined,
    placas: mPl ? mPl[1] : undefined,
    reps: mRepsParcial ? mRepsParcial[1] : mReps ? mReps[1] : undefined,
    parciales: mRepsParcial ? parseInt(mRepsParcial[2], 10) : undefined,
  };
}

/**
 * Parsea un objeto de ejercicio de registro o rutina para extraer el nombre limpio,
 * su modalidad (Estándar o Unilateral D/I, o Cardio), parciales, dropsets y sustitución.
 */
export function parsearEjercicioInfo(e: {
  nombre: string;
  series?: number | null;
  repeticiones?: number | null;
  peso?: number | null;
  completado?: boolean;
  sustituye_a_nombre?: string | null;
  es_unilateral?: boolean | null;
  esUnilateral?: boolean | null;
  detalles_json?: string | null;
}): InfoEjercicioParsed {
  const nombreRaw = (e.nombre || '').trim();

  // 1. Detectar si sustituye a otro ejercicio (sea por columna o en el texto)
  let sustituyeANombre = e.sustituye_a_nombre || null;
  const matchSust = nombreRaw.match(/↔\s*Sustituye\s+a\s+([^(\[]+)/i);
  if (matchSust && matchSust[1]) {
    sustituyeANombre = matchSust[1].trim();
  }

  // 2. Detectar si es unilateral por booleano explícito, tags [U], (U), [D/I], (D/I), o palabra unilateral
  const { baseSinResumen: rawSinResumen, resumenRaw } = extraerResumenFinalSeries(nombreRaw);
  const tieneTagUnilateral =
    Boolean(e.es_unilateral || e.esUnilateral) ||
    /^\[U(NILATERAL)?\]/i.test(rawSinResumen) ||
    /^\(U(NILATERAL)?\)/i.test(rawSinResumen) ||
    /^\[D\/I\]/i.test(rawSinResumen) ||
    /^\(D\/I\)/i.test(rawSinResumen) ||
    /\bunilateral(es)?\b/i.test(rawSinResumen);

  // Extraer el nombre base removiendo prefijos de unilateral, sustitución y bloque de series (...) al final
  let nombreSinTag = rawSinResumen
    .replace(/^\[U(NILATERAL)?\]\s*/i, '')
    .replace(/^\(U(NILATERAL)?\)\s*/i, '')
    .replace(/^\[D\/I\]\s*/i, '')
    .replace(/^\(D\/I\)\s*/i, '')
    .trim();
  nombreSinTag = nombreSinTag.replace(/↔\s*Sustituye\s+a\s+[^(\[]+/i, '').trim();
  const nombreLimpio = nombreSinTag || 'Ejercicio';

  let detallesJsonParsed: any[] = [];
  if (e.detalles_json) {
    try {
      const parsedJson = JSON.parse(e.detalles_json);
      if (Array.isArray(parsedJson)) detallesJsonParsed = parsedJson;
    } catch { /* sin detalles JSON */ }
  }
  const banderaCardioJson = detallesJsonParsed.some((item) => Boolean(item?.esCardio));
  const banderaUnilateralJson = detallesJsonParsed.some(
    (item) =>
      Boolean(item?.esUnilateral) ||
      Boolean(item?.pesoI) ||
      Boolean(item?.repsI) ||
      Boolean(item?.cargaI?.placas)
  );
  let detectadoCardioEnSets = false;
  const esCardioBase = esEjercicioCardio(nombreLimpio, null, banderaCardioJson);

  let detallesSets: SetDetalleParsed[] = [];
  let totalSeries = Number(e.series) || 0;
  let seriesCompletadas = 0;
  let tieneDatosReales = false;
  let detectadoUnilateralEnSets = false;
  let tieneParcialesGlobal = false;
  let tieneDropsetGlobal = false;
  const partesDatos: string[] = [];

  if (resumenRaw) {
    const rawSets = resumenRaw.split('•').map((s) => s.trim());
    totalSeries = Math.max(totalSeries, rawSets.length, detallesJsonParsed.length);

    rawSets.forEach((setStr, idx) => {
      const detalleJsonSet = detallesJsonParsed[idx];
      const esNoHecha =
        detalleJsonSet?.estado === 'no_hecha' ||
        setStr.includes('[NH]') ||
        setStr.toLowerCase().includes('[no_hecha]') ||
        setStr.toLowerCase().includes('[omitida]');
      const esFallo =
        detalleJsonSet?.estado === 'fallo' ||
        setStr.includes('[F]') ||
        setStr.toLowerCase().includes('[fallo]');
      const esWarmup =
        detalleJsonSet?.tipo === 'calentamiento' ||
        setStr.includes('[W]') ||
        setStr.toLowerCase().includes('[calentamiento]');
      const esIntervalo =
        detalleJsonSet?.tipo === 'intervalo' ||
        setStr.includes('[INT]') ||
        setStr.toLowerCase().includes('[intervalo]');
      const esRestPause =
        Boolean(detalleJsonSet?.esRestPause) || setStr.includes('[RP]');
      const estado: 'normal' | 'fallo' | 'no_hecha' = esNoHecha ? 'no_hecha' : esFallo ? 'fallo' : 'normal';
      const tipo: 'normal' | 'calentamiento' | 'fallo' | 'intervalo' = esWarmup
        ? 'calentamiento'
        : esIntervalo
        ? 'intervalo'
        : esFallo
        ? 'fallo'
        : 'normal';

      const completadoJson =
        typeof detalleJsonSet?.completado === 'boolean' ? detalleJsonSet.completado : undefined;
      const tieneCheck = setStr.includes('✓') || completadoJson === true;
      const isComplete = !esNoHecha && (tieneCheck || Boolean(e.completado));
      if (!esNoHecha && tieneCheck) seriesCompletadas++;
      const matchObjetivo = setStr.match(/\[OBJ:(\d{1,3})(?:[-–](\d{1,3}))?\]/i);

      const datosStr = setStr
        .replace(/^\d+ª:\s*/, '')
        .replace(/✓/g, '')
        .replace(/\[(NH|no_hecha|omitida|F|fallo|W|calentamiento|INT|intervalo|RP)\]/gi, '')
        .replace(/\[OBJ:\d{1,3}(?:[-–]\d{1,3})?\]/gi, '')
        .trim();

      let pesoD: string | undefined = detalleJsonSet?.pesoD ? String(detalleJsonSet.pesoD) : undefined;
      let placasD: string | undefined =
        detalleJsonSet?.carga?.tipo === 'placas' && Number(detalleJsonSet.carga.placas) > 0
          ? String(Math.floor(Number(detalleJsonSet.carga.placas)))
          : undefined;
      let repsD: string | undefined = detalleJsonSet?.repsD ? String(detalleJsonSet.repsD) : undefined;
      let pesoI: string | undefined = detalleJsonSet?.pesoI ? String(detalleJsonSet.pesoI) : undefined;
      let placasI: string | undefined =
        detalleJsonSet?.cargaI?.tipo === 'placas' && Number(detalleJsonSet.cargaI.placas) > 0
          ? String(Math.floor(Number(detalleJsonSet.cargaI.placas)))
          : undefined;
      let repsI: string | undefined = detalleJsonSet?.repsI ? String(detalleJsonSet.repsI) : undefined;
      let rir: string | undefined =
        detalleJsonSet?.rir !== undefined && detalleJsonSet?.rir !== null && detalleJsonSet?.rir !== ''
          ? String(detalleJsonSet.rir)
          : undefined;
      let nota: string | undefined = detalleJsonSet?.nota ? String(detalleJsonSet.nota) : undefined;
      let repsParciales: number | undefined =
        Number(detalleJsonSet?.repsParciales) > 0 ? Number(detalleJsonSet.repsParciales) : undefined;
      let repsMin: number | undefined =
        detalleJsonSet?.repsMin != null ? Number(detalleJsonSet.repsMin) : undefined;
      let repsMax: number | undefined =
        detalleJsonSet?.repsMax != null ? Number(detalleJsonSet.repsMax) : undefined;
      const tieneObjetivoExplicito = Boolean(matchObjetivo || repsMin != null || repsMax != null);
      if (matchObjetivo) {
        repsMin = Number(matchObjetivo[1]);
        repsMax = Number(matchObjetivo[2] || matchObjetivo[1]);
      }
      let esDropset = Boolean(detalleJsonSet?.esDropset);
      const drops: DropDetalleParsed[] = Array.isArray(detalleJsonSet?.drops)
        ? detalleJsonSet.drops.map((d: any, dIdx: number) => ({
            orden: Number(d?.orden) || dIdx + 1,
            kg: d?.kg != null ? String(d.kg) : '',
            reps: d?.reps != null ? String(d.reps) : '',
            rir: d?.rir != null && d.rir !== '' ? String(d.rir) : undefined,
          }))
        : [];

      let tiempoCardio: string | undefined = detalleJsonSet?.tiempo ? String(detalleJsonSet.tiempo) : undefined;
      let velocidad: string | undefined = detalleJsonSet?.velocidad ? String(detalleJsonSet.velocidad) : undefined;
      let distancia: string | undefined = detalleJsonSet?.distancia ? String(detalleJsonSet.distancia) : undefined;
      let ritmo: string | undefined = detalleJsonSet?.ritmo ? String(detalleJsonSet.ritmo) : undefined;
      let nivelCardio: string | undefined = detalleJsonSet?.nivelCardio ? String(detalleJsonSet.nivelCardio) : undefined;
      let intensidad: string | undefined = detalleJsonSet?.intensidad ? String(detalleJsonSet.intensidad) : undefined;

      // Tokens explícitos de cardio en el resumen
      const mVel = datosStr.match(/(?:^|\s)(\d+(?:[.,]\d+)?)km\/h(?=\s|$)/i);
      if (mVel && !velocidad) velocidad = mVel[1].replace(',', '.');
      const mRitmo = datosStr.match(/(?:^|\s)(\d{1,2}:\d{2}|\d+(?:[.,]\d+)?)\/km(?=\s|$)/i);
      if (mRitmo && !ritmo) ritmo = mRitmo[1].replace(',', '.');
      const mDist = datosStr.match(/(?:^|\s)(\d+(?:[.,]\d+)?)km(?=\s|$)/i);
      if (mDist && !distancia) distancia = mDist[1].replace(',', '.');
      const mNivel = datosStr.match(/(?:^|\s)Nv(\d+(?:[.,]\d+)?)(?=\s|$)/i);
      if (mNivel && !nivelCardio) nivelCardio = mNivel[1].replace(',', '.');
      const mReloj = datosStr.match(/(?:^|\s)(\d{1,3}:\d{2})(?=\s|$)/);
      const mMin = datosStr.match(/(?:^|\s)(\d+(?:[.,]\d+)?)m(?=\s|$)/i);
      if (!tiempoCardio) {
        if (mReloj) tiempoCardio = mReloj[1];
        else if (mMin) tiempoCardio = mMin[1].replace(',', '.');
      }
      const mZona = datosStr.match(/(?:^|\s)(Z[1-5])(?=\s|$)/i);
      const mRpe = datosStr.match(/(?:^|\s)RPE(\d+(?:[.,]\d+)?)(?=\s|$)/i);
      if (!intensidad) {
        if (mZona) intensidad = mZona[1].toUpperCase();
        else if (mRpe) intensidad = mRpe[1].replace(',', '.');
      }

      const esCardioSet =
        esCardioBase ||
        Boolean(detalleJsonSet?.esCardio) ||
        Boolean(mVel || mRitmo || mDist || mNivel || mMin || mZona || mRpe || (esIntervalo && mReloj));
      if (esCardioSet) {
        detectadoCardioEnSets = true;
      }

      // Separar cuerpo principal de drops y notas para que ningún texto libre contamine D/I o kg/reps
      const cuerpoSinDrops = !esCardioSet ? datosStr.split('→')[0].replace(/↓/g, '').trim() : datosStr;
      const cuerpoSinNotas = cuerpoSinDrops.replace(/\[.*?\]/g, '').trim();

      // Detectar Parciales "+Np"
      const matchParcial = !esCardioSet ? cuerpoSinNotas.match(/\+(\d+)p/i) : null;
      if (matchParcial && !repsParciales) {
        repsParciales = parseInt(matchParcial[1], 10);
      }
      if (repsParciales && repsParciales > 0) {
        tieneParcialesGlobal = true;
      }

      // Detectar Dropset si contiene flechas "→" o "↓"
      if (!esCardioSet && (datosStr.includes('→') || datosStr.includes('↓') || drops.length > 0)) {
        esDropset = true;
        tieneDropsetGlobal = true;

        if (drops.length === 0) {
          const dropParts = datosStr.split('→').map((p) => p.trim());
          if (dropParts.length > 1) {
            dropParts.slice(1).forEach((dp, dIdx) => {
              const dpLimpio = dp.replace(/↓/g, '').trim();
              const mKg = dpLimpio.match(/(\d+(?:[.,]\d+)?)k/i);
              const mReps = dpLimpio.match(/(\d+)r/i);
              const mRir = dpLimpio.match(/RIR\s*(\d+)/i);
              if (mKg || mReps) {
                drops.push({
                  orden: dIdx + 1,
                  kg: mKg ? mKg[1].replace(',', '.') : '',
                  reps: mReps ? mReps[1] : '',
                  rir: mRir ? mRir[1] : undefined,
                });
              }
            });
          }
        }
      }

      const esSetUnilateralTexto =
        !esCardioSet &&
        (cuerpoSinNotas.includes('|') ||
          /^D\b/i.test(cuerpoSinNotas) ||
          Boolean(detalleJsonSet?.esUnilateral));

      if (esSetUnilateralTexto) {
        detectadoUnilateralEnSets = true;
        const sinRir = cuerpoSinNotas.replace(/\bRIR\s*\d+(?:[-–]\d+)?/gi, '').trim();
        const partesLados = sinRir.split('|');
        const ladoD = parsearLadoUnilateral(partesLados[0] || '');
        const ladoI = parsearLadoUnilateral(partesLados[1] || '');

        if (!pesoD && ladoD.peso) pesoD = ladoD.peso;
        if (!placasD && ladoD.placas) placasD = ladoD.placas;
        if (!repsD && ladoD.reps) repsD = ladoD.reps;
        if (!repsParciales && ladoD.parciales) {
          repsParciales = ladoD.parciales;
          tieneParcialesGlobal = true;
        }

        if (!pesoI && ladoI.peso) pesoI = ladoI.peso;
        if (!placasI && ladoI.placas) placasI = ladoI.placas;
        if (!repsI && ladoI.reps) repsI = ladoI.reps;

        if (!tieneObjetivoExplicito && repsD && repsD.includes('-')) {
          const [minS, maxS] = repsD.split(/[-–]/);
          repsMin = parseInt(minS, 10) || undefined;
          repsMax = parseInt(maxS || minS, 10) || repsMin;
        }
      } else if (!esCardioSet) {
        // Bilateral normal
        const matchK = cuerpoSinNotas.match(/(?:^|\s)(\d+(?:[.,]\d+)?)k(?=\s|$)/i);
        if (matchK && !pesoD) pesoD = matchK[1].replace(',', '.');
        const matchPl = cuerpoSinNotas.match(/(?:^|\s)(\d+)pl(?=\s|$)/i);
        if (matchPl && !placasD) placasD = matchPl[1];
        const matchRParcial = cuerpoSinNotas.match(/(?:^|\s)(\d+)r?\+(\d+)p(?=\s|$)/i);
        const matchR = cuerpoSinNotas.match(/(?:^|\s)(\d+)(?:[-–](\d+))?r(?=\s|$)/i);
        if (!repsD) {
          if (matchRParcial) {
            repsD = matchRParcial[1];
          } else if (matchR) {
            repsD = matchR[2] ? `${matchR[1]}-${matchR[2]}` : matchR[1];
            if (!tieneObjetivoExplicito && matchR[2]) {
              repsMin = parseInt(matchR[1], 10);
              repsMax = parseInt(matchR[2], 10);
            }
          }
        }
      }

      const matchRIR = !esCardioSet ? cuerpoSinNotas.match(/RIR\s*(\d+(?:[-–]\d+)?)/i) : null;
      if (matchRIR && !rir) rir = matchRIR[1];

      const matchNota = datosStr.match(/\[(.*?)\]/);
      if (matchNota && !nota) nota = matchNota[1];

      const tieneContenidoSerie = Boolean(
        datosStr.length > 0 ||
          pesoD ||
          placasD ||
          repsD ||
          pesoI ||
          placasI ||
          repsI ||
          tiempoCardio ||
          velocidad ||
          distancia
      );
      if (tieneContenidoSerie) {
        tieneDatosReales = true;
        if (datosStr.length > 0) partesDatos.push(datosStr);
      }

      detallesSets.push({
        setNum: idx + 1,
        resumen: datosStr,
        completado: isComplete,
        pesoD,
        placasD,
        repsD,
        pesoI,
        placasI,
        repsI,
        rir,
        nota,
        repsParciales,
        tieneParciales: Boolean(repsParciales && repsParciales > 0),
        esDropset,
        esRestPause,
        drops: drops.length > 0 ? drops : undefined,
        estado,
        tipo,
        repsMin,
        repsMax,
        esCardio: esCardioSet,
        tiempoCardio,
        velocidad,
        distancia,
        ritmo,
        nivelCardio,
        intensidad,
      });
    });

    // Si detalles_json tiene más series que el resumen de texto (p. ej. series extra añadidas ese día), reconstruirlas también
    if (detallesJsonParsed.length > detallesSets.length) {
      for (let idx = detallesSets.length; idx < detallesJsonParsed.length; idx++) {
        const det = detallesJsonParsed[idx] || {};
        const estado: 'normal' | 'fallo' | 'no_hecha' = det.estado || 'normal';
        const esNoHecha = estado === 'no_hecha';
        const isComplete = !esNoHecha && Boolean(det.completado ?? e.completado);
        if (isComplete) seriesCompletadas++;
        const placasDJson =
          det?.carga?.tipo === 'placas' && Number(det.carga.placas) > 0
            ? String(Math.floor(Number(det.carga.placas)))
            : undefined;
        const placasIJson =
          det?.cargaI?.tipo === 'placas' && Number(det.cargaI.placas) > 0
            ? String(Math.floor(Number(det.cargaI.placas)))
            : undefined;
        if (det.esUnilateral || det.pesoI || det.repsI || placasIJson) {
          detectadoUnilateralEnSets = true;
        }
        if (det.pesoD || det.repsD || placasDJson || det.pesoI || det.repsI || det.tiempo) {
          tieneDatosReales = true;
        }
        detallesSets.push({
          setNum: idx + 1,
          resumen: '',
          completado: isComplete,
          pesoD: det.pesoD ? String(det.pesoD) : undefined,
          placasD: placasDJson,
          repsD: det.repsD ? String(det.repsD) : undefined,
          pesoI: det.pesoI ? String(det.pesoI) : undefined,
          placasI: placasIJson,
          repsI: det.repsI ? String(det.repsI) : undefined,
          rir: det.rir != null && det.rir !== '' ? String(det.rir) : undefined,
          nota: det.nota ? String(det.nota) : undefined,
          repsParciales: Number(det.repsParciales) || undefined,
          tieneParciales: Number(det.repsParciales) > 0,
          esDropset: Boolean(det.esDropset),
          esRestPause: Boolean(det.esRestPause),
          drops: Array.isArray(det.drops) ? det.drops : undefined,
          estado,
          tipo: det.tipo || 'normal',
          repsMin: det.repsMin ?? undefined,
          repsMax: det.repsMax ?? undefined,
          esCardio: Boolean(det.esCardio || esCardioBase),
          tiempoCardio: det.tiempo ? String(det.tiempo) : undefined,
          velocidad: det.velocidad ? String(det.velocidad) : undefined,
          distancia: det.distancia ? String(det.distancia) : undefined,
          ritmo: det.ritmo ? String(det.ritmo) : undefined,
          nivelCardio: det.nivelCardio ? String(det.nivelCardio) : undefined,
          intensidad: det.intensidad ? String(det.intensidad) : undefined,
        });
      }
    }

    if (
      e.completado &&
      seriesCompletadas === 0 &&
      totalSeries > 0 &&
      !rawSets.some((setStr) => /\[(NH|no_hecha|omitida)\]/i.test(setStr))
    ) {
      seriesCompletadas = totalSeries - detallesSets.filter((set) => set.estado === 'no_hecha').length;
    }
  } else if (detallesJsonParsed.length > 0) {
    totalSeries = Math.max(totalSeries, detallesJsonParsed.length);
    detallesJsonParsed.forEach((det, idx) => {
      const estado: 'normal' | 'fallo' | 'no_hecha' = det?.estado || 'normal';
      const esNoHecha = estado === 'no_hecha';
      const isComplete = !esNoHecha && Boolean(det?.completado ?? e.completado);
      if (isComplete) seriesCompletadas++;
      const placasDJson =
        det?.carga?.tipo === 'placas' && Number(det.carga.placas) > 0
          ? String(Math.floor(Number(det.carga.placas)))
          : undefined;
      const placasIJson =
        det?.cargaI?.tipo === 'placas' && Number(det.cargaI.placas) > 0
          ? String(Math.floor(Number(det.cargaI.placas)))
          : undefined;
      if (det?.esUnilateral || det?.pesoI || det?.repsI || placasIJson) {
        detectadoUnilateralEnSets = true;
      }
      if (det?.pesoD || det?.repsD || placasDJson || det?.pesoI || det?.repsI || det?.tiempo) {
        tieneDatosReales = true;
      }
      detallesSets.push({
        setNum: idx + 1,
        resumen: '',
        completado: isComplete,
        pesoD: det?.pesoD ? String(det.pesoD) : undefined,
        placasD: placasDJson,
        repsD: det?.repsD ? String(det.repsD) : undefined,
        pesoI: det?.pesoI ? String(det.pesoI) : undefined,
        placasI: placasIJson,
        repsI: det?.repsI ? String(det.repsI) : undefined,
        rir: det?.rir != null && det.rir !== '' ? String(det.rir) : undefined,
        nota: det?.nota ? String(det.nota) : undefined,
        repsParciales: Number(det?.repsParciales) || undefined,
        tieneParciales: Number(det?.repsParciales) > 0,
        esDropset: Boolean(det?.esDropset),
        esRestPause: Boolean(det?.esRestPause),
        drops: Array.isArray(det?.drops) ? det.drops : undefined,
        estado,
        tipo: det?.tipo || 'normal',
        repsMin: det?.repsMin ?? undefined,
        repsMax: det?.repsMax ?? undefined,
        esCardio: Boolean(det?.esCardio || esCardioBase),
        tiempoCardio: det?.tiempo ? String(det.tiempo) : undefined,
        velocidad: det?.velocidad ? String(det.velocidad) : undefined,
        distancia: det?.distancia ? String(det.distancia) : undefined,
        ritmo: det?.ritmo ? String(det.ritmo) : undefined,
        nivelCardio: det?.nivelCardio ? String(det.nivelCardio) : undefined,
        intensidad: det?.intensidad ? String(det.intensidad) : undefined,
      });
    });
  } else {
    if (e.peso || e.repeticiones) {
      tieneDatosReales = true;
      const p = e.peso ? `${e.peso} kg` : '';
      const r = e.repeticiones ? `${e.repeticiones} reps` : '';
      partesDatos.push([p, r].filter(Boolean).join(' × '));
    }
    if (e.completado) {
      seriesCompletadas = totalSeries || 1;
    }
  }

  const esCardio = esCardioBase || detectadoCardioEnSets || esNombreCardio(nombreLimpio);
  const esUnilateral =
    !esCardio && (tieneTagUnilateral || banderaUnilateralJson || detectadoUnilateralEnSets);

  // 4. Formatear resumen visual estilizado para chips/badges
  let resumenVisual: string | null = null;

  if (tieneDatosReales && partesDatos.length > 0) {
    if (partesDatos.length <= 2) {
      resumenVisual = partesDatos.join(' · ');
    } else {
      resumenVisual = `${partesDatos[0]} · ${partesDatos.length} ${esCardio ? 'splits' : 'series'}`;
    }
  } else if (totalSeries > 0) {
    if (esCardio) {
      resumenVisual = `${totalSeries} ${totalSeries === 1 ? 'split' : 'splits'}`;
    } else {
      resumenVisual = esUnilateral ? `${totalSeries} series (D/I)` : `${totalSeries} series`;
    }
  }

  return {
    nombreLimpio,
    esUnilateral,
    esCardio,
    resumenVisual,
    totalSeries,
    seriesCompletadas,
    tieneDatosReales,
    detallesSets,
    tieneParciales: tieneParcialesGlobal,
    tieneDropset: tieneDropsetGlobal,
    sustituyeANombre,
  };
}
