// The days of the time zones, for the scenarios about dates.
const local = (timeZone, moment) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "medium" }).format(
    moment
  );

export const dayIn = (timeZone, moment) => local(timeZone, moment).slice(0, 10);

const EDGES = ["Pacific/Kiritimati", "Pacific/Pago_Pago"];

/** A zone whose day is not the day in UTC now. One of the two edges always has another day. */
export function zoneWithAnotherDay(now) {
  const timeZone = EDGES.find((zone) => dayIn(zone, now) !== dayIn("UTC", now));

  return { timeZone, day: dayIn(timeZone, now) };
}

/**
 * Whether a stored date is this day: the plain day (midnight in UTC), noon in UTC as the admin
 * panel writes it, or the start of the day in the zone. Any other hour can be another day.
 */
export const isDay = (stored, day, timeZone) =>
  [`${day}T00:00:00.000Z`, `${day}T12:00:00.000Z`].includes(stored) ||
  (Boolean(stored) && local(timeZone, new Date(stored)) === `${day} 00:00:00`);
