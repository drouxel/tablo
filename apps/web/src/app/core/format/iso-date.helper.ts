const LOCALE = 'fr-FR';
const UTC_DAY_OPTIONS = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
} as const;

const dayFormatter = new Intl.DateTimeFormat(LOCALE, UTC_DAY_OPTIONS);
const dayWithWeekdayFormatter = new Intl.DateTimeFormat(LOCALE, {
  ...UTC_DAY_OPTIONS,
  weekday: 'long',
});

const MONTH_NUMBER_OFFSET = 1;
const ISO_DATE_PART_WIDTH = 2;

/** Formate une date au format `AAAA-MM-JJ` d'après le calendrier local, par exemple `2026-11-28`. */
export function formatLocalIsoDate(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + MONTH_NUMBER_OFFSET).padStart(ISO_DATE_PART_WIDTH, '0');
  const day = String(date.getDate()).padStart(ISO_DATE_PART_WIDTH, '0');
  return `${year}-${month}-${day}`;
}

/** Formate `2026-11-28` en « 28 novembre 2026 ». */
export function formatIsoDate(isoDate: string): string {
  return dayFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Formate `2026-11-28` en « samedi 28 novembre 2026 ». */
export function formatIsoDateWithWeekday(isoDate: string): string {
  return dayWithWeekdayFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}
