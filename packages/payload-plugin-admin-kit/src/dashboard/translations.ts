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

  queueWaiting: "{{count}} waiting · oldest first",

  workQueueUnknown: "No queue named “{{queue}}” in the admin kit's queues.",
  workQueueMissing:
    "No shared preset named “{{preset}}” on {{collection}}. Create it in the list, share it with everyone, or fix the name in the admin kit's queues.",

  scheduledPublish: "Publish · {{time}}",
  scheduledUnpublish: "Unpublish · {{time}}",

  staleTitle: "Not updated in {{days}} days",

  recentBy: "{{who}} · {{where}}",

  photoEdit: "Edit {{label}}",

  galleryTitle: "Widget gallery",
  galleryIntro: "{{count}} widgets with live data, and every widget kind in each preview state.",
  galleryOnFor: "On by default for {{roles}}",
  galleryAvailable: "Available",
  galleryEveryone: "everyone else",
  galleryStates: "Preview states",
  galleryStateLoading: "Loading",
  galleryStateEmpty: "Empty",
  galleryStateNoAccess: "No access",
  galleryStateError: "Error",

  kindMetric: "Metrics",
  kindMetrics: "Metric bands",
  kindTimeSeries: "Trends",
  kindBreakdown: "Breakdowns",
  kindRankedList: "Rankings",
  kindRecordList: "Records",
  kindQueue: "Work queues",
  kindContentHealth: "Content health",
  kindQuickActions: "Actions",
  kindPhotoCard: "Featured",
  kindHeatmap: "Patterns",
  kindRecent: "Activity",
  kindScheduled: "Scheduled",
  kindStale: "Stale content",
  kindCustom: "Project widgets",
};

export type DashboardKey = keyof typeof en;
