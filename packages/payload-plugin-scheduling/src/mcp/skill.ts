export const SCHEDULING_SKILL = {
  description:
    "Scheduled publishing: what an agent can do when a user wants a document published later.",
  body: `# Scheduled publishing

Use this when the user wants a document published or unpublished at a later time.

## How it works

- The collections and globals the project listed in the plugin have a "Schedule Publish" date picker in the admin sidebar.
  The user picks Publish or Unpublish and a date there.
- Scheduling creates a job in Payload's job queue.
  A cron later runs it as the user who scheduled it, if that user may still update the document.
- The plugin adds no field and no tool.
  Payload's collection tools cannot create or cancel a schedule, and you cannot read which schedules exist.

## What you can do

1. Tell the user at once that you cannot set or cancel a schedule, and that they do it in the admin.
2. Prepare the document: change it with the collection's update tool and \`draft: true\`, so nothing goes live.
3. Tell the user to open the document in the admin and set Schedule Publish in the sidebar.
   Name the collection and the document id.

## Rules

- Never publish a document now as a substitute for scheduling it.
  Publishing changes what site visitors see at once.
- Ask the user before you publish anything or set a document to unpublished.
- Do not say a document is scheduled: you cannot check.
  Say what you prepared and what the user still has to do.
- \`Forbidden\` means the user may not do this, and \`Not found\` that they cannot see the document: tell the user and do not retry.
- Finish with the document id and whether it is a draft.
`,
};
