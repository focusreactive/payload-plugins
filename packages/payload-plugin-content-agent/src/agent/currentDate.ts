const serverTimeZone = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The day at `now` in `timeZone`: the weekday, and the date as YYYY-MM-DD. */
function dayIn(timeZone: string, now: Date): { weekday: string; date: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((found) => found.type === type)?.value ?? "";

  return {
    weekday: part("weekday"),
    date: `${part("year")}-${part("month")}-${part("day")}`,
  };
}

/**
 * The day of the person, or of the server when the chat sent no time zone. A model has no clock
 * and takes a day from its training, so the agent, the editor and the reviewer get this line.
 * It has no time of day, so the text stays the same for all requests of one day.
 */
export function todayLine(timeZone: string = serverTimeZone(), now: Date = new Date()): string {
  const { weekday, date } = dayIn(timeZone, now);

  return `Today is ${weekday}, ${date} (time zone ${timeZone}).`;
}

export const currentDateNote = (timeZone?: string, now?: Date): string =>
  `\n# Current Date\n${todayLine(timeZone, now)} Count "now", "last month" and every other relative date from it.`;
