export const CAIRO_TIME_ZONE = 'Africa/Cairo';

const cairoDatePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAIRO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const cairoFullPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAIRO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const arabicTimeFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const arabicShortDateFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const arabicLongDateFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const arabicDateTimeFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: CAIRO_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function getCairoTodayDateString(): string {
  return cairoDatePartsFormatter.format(new Date());
}

export function getCairoDateString(iso: string): string {
  return cairoDatePartsFormatter.format(new Date(iso));
}

function getCairoOffsetMinutesAt(utcMs: number): number {
  const parts = cairoFullPartsFormatter.formatToParts(new Date(utcMs));
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };
  const asUtcMs = Date.UTC(
    lookup('year'),
    lookup('month') - 1,
    lookup('day'),
    lookup('hour'),
    lookup('minute'),
    lookup('second'),
  );
  return Math.round((asUtcMs - utcMs) / 60000);
}

/**
 * Converts a local Africa/Cairo date ("YYYY-MM-DD") and time ("HH:MM")
 * to an exact ISO timestamptz string, accounting for Egypt DST changes.
 */
export function cairoDateTimeToUtcIso(dateStr: string, timeStr: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const [hStr, minStr] = timeStr.split(':');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hStr);
  const minute = Number(minStr);

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offsetFirst = getCairoOffsetMinutesAt(naiveUtcMs);
  const guessMs = naiveUtcMs - offsetFirst * 60000;
  const offsetSecond = getCairoOffsetMinutesAt(guessMs);
  const exactUtcMs = naiveUtcMs - offsetSecond * 60000;

  return new Date(exactUtcMs).toISOString();
}

export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const base = Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + deltaDays);
  const next = new Date(base);
  const y = String(next.getUTCFullYear()).padStart(4, '0');
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCairoDayBoundsUtc(dateStr: string): {
  startIso: string;
  endIso: string;
} {
  return {
    startIso: cairoDateTimeToUtcIso(dateStr, '00:00'),
    endIso: cairoDateTimeToUtcIso(addDaysToDateString(dateStr, 1), '00:00'),
  };
}

/**
 * Returns the 7 dates (Saturday through Friday) for the week containing dateStr.
 */
export function getCairoWeekDates(dateStr: string): string[] {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const utcDate = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const dayOfWeek = utcDate.getUTCDay(); // 0=Sun ... 6=Sat
  const daysSinceSaturday = (dayOfWeek + 1) % 7;
  const saturdayStr = addDaysToDateString(dateStr, -daysSinceSaturday);
  return Array.from({ length: 7 }, (_, index) =>
    addDaysToDateString(saturdayStr, index),
  );
}

export function formatCairoTime(iso: string): string {
  return arabicTimeFormatter.format(new Date(iso));
}

export function formatCairoTimeRange(startsAtIso: string, durationMin: number): string {
  const startMs = new Date(startsAtIso).getTime();
  const endIso = new Date(startMs + durationMin * 60000).toISOString();
  return `${formatCairoTime(startsAtIso)} - ${formatCairoTime(endIso)}`;
}

export function formatCairoShortDate(dateStr: string): string {
  return arabicShortDateFormatter.format(new Date(cairoDateTimeToUtcIso(dateStr, '12:00')));
}

export function formatCairoLongDate(dateStr: string): string {
  return arabicLongDateFormatter.format(new Date(cairoDateTimeToUtcIso(dateStr, '12:00')));
}

export function formatCairoDateTime(iso: string): string {
  return arabicDateTimeFormatter.format(new Date(iso));
}

export function rangesOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}
