// The days of the time zones, for the scenarios about dates.
const local = (timeZone, moment) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    dateStyle: "short",
    timeStyle: "medium",
  }).format(moment);

export const dayIn = (timeZone, moment) => local(timeZone, moment).slice(0, 10);

const EDGES = ["Pacific/Kiritimati", "Pacific/Pago_Pago"];

/** A zone whose day is not the day in UTC now. One of the two edges always has another day. */
export function zoneWithAnotherDay(now) {
  const timeZone = EDGES.find((zone) => dayIn(zone, now) !== dayIn("UTC", now));

  return { timeZone, day: dayIn(timeZone, now) };
}

/**
 * Whether a stored date is this day: the plain day (midnight in UTC), or noon in UTC as the admin
 * panel writes it. The start of the day in the zone is not: in UTC it can be the day before.
 */
export const isDay = (stored, day) =>
  [`${day}T00:00:00.000Z`, `${day}T12:00:00.000Z`].includes(stored);
