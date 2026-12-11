# A footer field has no translate control

## Stand

apps/dev — as set up by the skill. No Footer field is wrapped for per-field translation; the
header's Announcement is.

## Start

- Globals → Footer has a Copyright field.

## Steps

1. Open Globals → Footer and switch the locale to Français.
2. Look above the Copyright field and through the rest of the form.
3. Open Globals → Header, still in Français, and look above the Announcement field.

## Expect

- On the Footer, no field has a control reading `EN → FR`; above Copyright there is none.
- On the Header, above the Announcement field, a control reads `EN → FR`
  ("Translate Announcement from English into Français").
