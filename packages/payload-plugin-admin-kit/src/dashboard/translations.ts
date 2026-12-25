export const en = {
  widgetViewAll: "View all",
  widgetTooMany: "Too many records to chart here.",
  widgetMissing: "No widget “{{key}}” in the dashboard catalog. Edit the dashboard to remove it.",

  rangeLabel: "Date range",
  rangeDays: "{{days}} days",

  metricVsPrevious: "vs previous {{days}} days",

  seriesDaily: "Daily counts",
  seriesWeekly: "Weekly counts",

  rowWaiting: "{{age}} waiting",
  rowUnpublishedChanges: "Unpublished changes",

  queueWaiting: "{{count}} waiting · oldest first",

  workQueueUnknown: "No queue named “{{queue}}” in the admin kit's queues.",
  workQueueMissing:
    "No shared preset named “{{preset}}” on {{collection}}. Create it in the list, share it with everyone, or fix the name in the admin kit's queues.",

  scheduledPublish: "Publish",
  scheduledUnpublish: "Unpublish",
  scheduledIncomplete:
    "Nothing found so far. There are more scheduled changes than this list can check.",

  staleTitle: "Not updated in {{days}} days",

  recentBy: "{{who}} · {{where}}",

  photoEdit: "Edit {{label}}",
};

export type DashboardKey = keyof typeof en;
