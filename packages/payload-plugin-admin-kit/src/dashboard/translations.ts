export const en = {
  widgetError: "This widget could not be loaded. Reload the page to try again.",
  widgetViewAll: "View all",

  workQueueTitle: "Work queue",
  workQueueField: "Queue",
  workQueuePick:
    "Choose a queue for this widget: edit the dashboard and open the widget's settings.",
  workQueueMissing:
    "No shared preset named “{{preset}}” on {{collection}}. Create it in the list, share it with everyone, or fix the name in the admin kit's queues.",
  workQueueEmpty: "Nothing in this queue right now.",

  quickCreateTitle: "Create",
  quickCreateItem: "New {{label}}",
  quickCreateEmpty: "You can't create documents in any collection.",

  scheduledTitle: "Scheduled",
  scheduledPublish: "Publishes {{when}}",
  scheduledUnpublish: "Unpublishes {{when}}",
  scheduledEmpty: "Nothing is scheduled. Schedule a publish from a document's Publish button.",

  staleWidget: "Stale content",
  staleTitle: "Not updated in {{days}} days",
  staleUpdated: "Updated {{when}}",
  staleEmpty: "Everything here was updated in the last {{days}} days.",

  recentTitle: "Recent activity",
  recentBy: "{{who}} · {{when}}",
  recentEmpty: "No changes yet.",
};

export type DashboardKey = keyof typeof en;
