const UNKNOWN_ZONE = "Etc/Unknown";

/** With an empty `TZ` the server names a zone that `Intl` does not take back. */
function serverTimeZone(): string {
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();

  return !timeZone || timeZone === UNKNOWN_ZONE ? "UTC" : timeZone;
}

function partsIn(timeZone: string, moment: Date, options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    ...options,
  });
  const parts = format.formatToParts(moment);

  return (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((found) => found.type === type)?.value ?? "";
}

/** The day at `now` in `timeZone`: the weekday, and the date as YYYY-MM-DD. */
function dayIn(timeZone: string, now: Date): { weekday: string; date: string } {
  const part = partsIn(timeZone, now, {
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return {
    weekday: part("weekday"),
    date: `${part("year")}-${part("month")}-${part("day")}`,
  };
}

/** The offset of the zone at a moment, such as `+09:00`. */
const offsetAt = (timeZone: string, moment: Date): string =>
  partsIn(timeZone, moment, { timeZoneName: "longOffset" })("timeZoneName").replace("GMT", "") ||
  "+00:00";

/** The first moment of a day, with the offset that the zone has then: the clocks can change. */
function startOf(date: string, timeZone: string): string {
  const guess = new Date(`${date}T00:00:00${offsetAt(timeZone, new Date(`${date}T00:00:00Z`))}`);

  return `${date}T00:00:00${offsetAt(timeZone, guess)}`;
}

function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);

  next.setUTCDate(next.getUTCDate() + 1);

  return next.toISOString().slice(0, 10);
}

/** What the models of one request read about the date. */
export interface Today {
  /** The day, for the editor, the reviewer and the search in the memory. */
  line: string;
  /** The day and how to count from it, for the agent of the chat. */
  note: string;
}

/**
 * The day of the person, or of the server when the chat sent no time zone. A model has no clock
 * and takes a day from its training. Make it once per request: a request that runs over midnight
 * keeps one day. It has no time of day, so the text stays the same for all requests of one day.
 */
export function todayOf(timeZone: string = serverTimeZone(), now: Date = new Date()): Today {
  const { weekday, date } = dayIn(timeZone, now);
  const line = `Today is ${weekday}, ${date} (time zone ${timeZone}).`;
  const [start, end] = [date, dayAfter(date)].map((day) => startOf(day, timeZone));

  return {
    line,
    note:
      `\n# Current Date\n${line} Count "now", "last month" and every other relative date in the last message of the person from it. ` +
      "Earlier messages can be from earlier days. " +
      `A filter on a date takes a plain day as midnight UTC, so give the start and the end of the day with the offset: today is from ${start} to before ${end}. ` +
      `This is only for filters: to write a day into a field, give the plain day, such as ${date}.`,
  };
}
