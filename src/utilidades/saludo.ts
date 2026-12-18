import { differenceInCalendarDays, parseISO, subDays } from 'date-fns';
import type { ResumenEntrenamientoSaludo } from '../tipos';
import { aISO, diasDeSemana } from './fechas';

export type TonoSaludo = 'activo' | 'exito' | 'entreno' | 'calma' | 'info';

export type SesionActivaSaludo = {
  nombreRutina: string;
  seriesCompletadas: number;
  totalSeries: number;
};

export type EntradaSaludoDinamico = {
  nombre?: string | null;
  registros: ResumenEntrenamientoSaludo[];
  sesionActiva?: SesionActivaSaludo | null;
  ahora?: Date;
  /** Si es false, aún no se han cargado las métricas (evita mensajes falsos). */
  metricasListas?: boolean;
};

export type SaludoDinamico = {
  eyebrow: string;
  titulo: string;
  detalle: string;
  tono: TonoSaludo;
};

const MAX_DIAS_RACHA = 366;

function nombreParaSaludo(nombre?: string | null): string {
  const limpio = (nombre || '').trim();
  if (!limpio) return '';
  // La cuenta local por defecto se llama "Modo Invitado / Local": no es un
  // nombre de persona y sonaría raro en el saludo.
  if (/^modo invitado\b/i.test(limpio)) return '';
  return limpio;
}

function saludoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return 'Buenos días';
  if (hora >= 12 && hora < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

function conNombre(base: string, nombre: string): string {
  return nombre ? `${base}, ${nombre}` : base;
}

function pluralSesiones(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? 'sesión' : 'sesiones'}`;
}

function etiquetaRutinasPendientes(
  pendientes: ResumenEntrenamientoSaludo[]
): string {
  const nombres = Array.from(
    new Set(
      pendientes
        .map((registro) => (registro.nombreRutina || '').trim())
        .filter(Boolean)
    )
  );

  if (nombres.length === 0) {
    return pendientes.length === 1 ? 'tu rutina' : 'tus rutinas';
  }
  if (nombres.length === 1) return nombres[0];
  return `${nombres[0]} y ${nombres.length - 1} más`;
}

/**
 * Construye un saludo editorial dinámico al estilo Claude: cambia según la
 * hora, la sesión en curso, el entrenamiento de hoy, la racha y el volumen
 * semanal. No usa la fecha seleccionada del carrusel, sino el momento real.
 */
export function construirSaludoDinamico({
  nombre,
  registros,
  sesionActiva,
  ahora = new Date(),
  metricasListas = true,
}: EntradaSaludoDinamico): SaludoDinamico {
  const hora = ahora.getHours();
  const nombreSaludo = nombreParaSaludo(nombre);
  const saludoHora = conNombre(saludoPorHora(hora), nombreSaludo);

  if (!metricasListas) {
    return {
      eyebrow: 'TU DÍA',
      titulo: saludoHora,
      detalle: 'Preparando tu resumen de entrenamiento…',
      tono: 'info',
    };
  }

  if (sesionActiva) {
    const total = Math.max(0, sesionActiva.totalSeries);
    const hechas = Math.min(total, Math.max(0, sesionActiva.seriesCompletadas));
    const nombreRutina = sesionActiva.nombreRutina || 'Entrenamiento';
    if (total <= 0) {
      return {
        eyebrow: 'SESIÓN EN CURSO',
        titulo: conNombre('A darle', nombreSaludo),
        detalle: `${nombreRutina} está abierto. Retómalo cuando quieras.`,
        tono: 'activo',
      };
    }
    const restantes = Math.max(0, total - hechas);
    const sufijo =
      restantes === 0
        ? 'lista para cerrar'
        : `faltan ${restantes} ${restantes === 1 ? 'serie' : 'series'}`;
    return {
      eyebrow: 'SESIÓN EN CURSO',
      titulo: conNombre('A darle', nombreSaludo),
      detalle: `${nombreRutina} · ${hechas}/${total} series · ${sufijo}`,
      tono: 'activo',
    };
  }

  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const hoyISO = aISO(hoy);
  const fechasSemana = diasDeSemana(hoy).map(aISO);
  const fechasCompletadas = new Set(
    registros.filter((registro) => registro.completado).map((r) => r.fecha)
  );
  const sesionesSemana = registros.filter(
    (registro) =>
      registro.completado &&
      registro.fecha <= hoyISO &&
      fechasSemana.includes(registro.fecha)
  ).length;
  const registrosHoy = registros.filter((registro) => registro.fecha === hoyISO);
  const hayCompletadoHoy = registrosHoy.some((registro) => registro.completado);
  const pendientesHoy = registrosHoy.filter(
    (registro) => registro.tieneRutina && !registro.completado
  );

  // La racha sigue viva durante el día aunque todavía no se entrene hoy:
  // en ese caso se cuenta desde ayer hacia atrás.
  let racha = 0;
  let cursor = hayCompletadoHoy ? hoy : subDays(hoy, 1);
  while (racha < MAX_DIAS_RACHA && fechasCompletadas.has(aISO(cursor))) {
    racha += 1;
    cursor = subDays(cursor, 1);
  }

  const fechasOrdenadas = Array.from(fechasCompletadas)
    .filter((fecha) => fecha <= hoyISO)
    .sort();
  const ultimaFecha = fechasOrdenadas[fechasOrdenadas.length - 1];
  const diasDesdeUltimo = ultimaFecha
    ? differenceInCalendarDays(hoy, parseISO(ultimaFecha))
    : null;

  if (hayCompletadoHoy) {
    const detalle: string[] = [];
    if (racha >= 2) {
      detalle.push(`Racha de ${racha} días`);
    } else {
      detalle.push('Sesión de hoy completada');
    }
    if (pendientesHoy.length > 0) {
      detalle.push(
        `${pendientesHoy.length} ${
          pendientesHoy.length === 1 ? 'rutina pendiente' : 'rutinas pendientes'
        } hoy`
      );
    } else if (sesionesSemana > 1) {
      detalle.push(`${pluralSesiones(sesionesSemana)} esta semana`);
    }

    return {
      eyebrow: racha >= 2 ? `RACHA DE ${racha} DÍAS` : 'OBJETIVO DE HOY',
      titulo: conNombre(
        racha >= 5
          ? 'Imparable'
          : racha >= 2
            ? 'Gran trabajo'
            : sesionesSemana >= 4
              ? 'Buen ritmo'
              : 'Buen trabajo',
        nombreSaludo
      ),
      detalle: detalle.join(' · '),
      tono: 'exito',
    };
  }

  if (pendientesHoy.length > 0) {
    const etiqueta = etiquetaRutinasPendientes(pendientesHoy);
    const esNoche = hora >= 21 || hora < 5;
    const detalle: string[] = [
      esNoche ? `${etiqueta} sigue pendiente` : `Hoy toca ${etiqueta}`,
    ];
    if (racha >= 2) {
      detalle.push(`racha de ${racha} días`);
    } else if (sesionesSemana > 0) {
      detalle.push(`${pluralSesiones(sesionesSemana)} esta semana`);
    } else {
      detalle.push('primera sesión de la semana');
    }

    return {
      eyebrow: esNoche
        ? 'ENTRENO PENDIENTE'
        : racha >= 3
          ? `RACHA DE ${racha} DÍAS`
          : 'DÍA DE ENTRENO',
      titulo: saludoHora,
      detalle: detalle.join(' · '),
      tono: 'entreno',
    };
  }

  if (racha >= 2) {
    return {
      eyebrow: `RACHA DE ${racha} DÍAS`,
      titulo: saludoHora,
      detalle: `Llevas ${racha} días seguidos entrenando. Hoy toca recuperar.`,
      tono: 'info',
    };
  }

  if (racha === 1) {
    return {
      eyebrow: 'DÍA DE RECUPERACIÓN',
      titulo: saludoHora,
      detalle:
        sesionesSemana > 1
          ? `${pluralSesiones(sesionesSemana)} esta semana. Descansa y vuelve más fuerte.`
          : 'Ayer entrenaste. Hoy descansa y vuelve más fuerte.',
      tono: 'calma',
    };
  }

  if (sesionesSemana > 0) {
    const pausa = diasDesdeUltimo !== null && diasDesdeUltimo >= 3;
    return {
      eyebrow: pausa ? 'RETOMEMOS' : 'DÍA DE DESCANSO',
      titulo: saludoHora,
      detalle: pausa
        ? `Tu último entreno fue hace ${diasDesdeUltimo} días. Hoy es buen día para retomar.`
        : `Sin entreno hoy · ${pluralSesiones(sesionesSemana)} esta semana.`,
      tono: pausa ? 'info' : 'calma',
    };
  }

  if (diasDesdeUltimo !== null) {
    return {
      eyebrow: 'RETOMEMOS',
      titulo: saludoHora,
      detalle: `Tu último entreno fue hace ${diasDesdeUltimo} días. Hoy es buen día para retomar.`,
      tono: 'info',
    };
  }

  return {
    eyebrow: 'EMPECEMOS',
    titulo: saludoHora,
    detalle: 'Aún no registras entrenos. Elige una rutina y estrena tu semana.',
    tono: 'info',
  };
}
