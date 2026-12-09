const TOOL = (name: string) => `translator_${name}`;

export const TRANSLATOR_SKILL = {
  description:
    "Machine translation of localized documents: translate into locales, bulk jobs, status, stale translations, publish, cancel.",
  body: `# Translator

Use this when the user wants a document's localized content translated into other locales, or wants to know the state of translations.

## How it works

- A translation copies the source locale of a document into one or more target locales with a translation provider.
  The provider costs money on every run.
- Translating is a job.
  \`${TOOL("translateDocument")}\` and \`${TOOL("translateInBulk")}\` queue jobs and answer at once, with \`queued\` (jobs) and \`documents\`.
  The job runs later, or inline when the project runs jobs inline.
- A job runs as the user who queued it, with that user's rights on the source and the target.
  Without publishing, the translation is saved as a draft of the target locale.
- A job has the status \`pending\`, \`running\`, \`completed\` or \`failed\`.
  A failed job stays visible for a limited time only.
- Locale codes are the project's own, for example \`en\`, \`de\`.
  A target locale that is the source or unknown is dropped, and none left is an error.
- Collections and documents are named by slug and id.
  Find ids with the collection's find tool.

## Translate one document

1. Find the document's id.
2. Call \`${TOOL("translateDocument")}\` with \`{ collection_slug, collection_id, source_lng, target_lng: ["de", "fr"] }\`.
   \`strategy\` is \`overwrite\` (default) or \`skip_existing\`, which leaves locales that already have content.
3. Check progress with \`${TOOL("getDocumentStatus")}\`.
4. If a job stays \`pending\` and the user wants it now, call \`${TOOL("runJob")}\` with the job \`id\`.
   A \`failed\` job is not revived: queue a new translation.

## Translate many documents

Bulk jobs spend the provider budget in proportion to documents times locales.
Before you call \`${TOOL("translateInBulk")}\`:

1. Work out the exact list of documents and locales.
2. Tell the user the number of documents, the locales, the strategy and whether it publishes, and wait for a yes.
3. Call it with \`{ collection_slug, collection_ids: [...], source_lng, target_lng: [...] }\`.
   It queues up to the project's limit per request and refuses more.
   Never queue a collection "to be safe".

## Translate and publish

\`${TOOL("translateAndPublish")}\` queues the same jobs and publishes each target locale when its translation is done.
Visitors see the result, so ask the user first, as for bulk.
Without this tool, translations stay drafts, and the user publishes them in the admin panel or with the collection's update tool.

## Read state

- \`${TOOL("getDocumentStatus")}\` with \`{ collection_slug, collection_id }\`: the latest job per target locale, with \`status\`, \`error\` and \`can_manage\`.
- \`${TOOL("getCollectionStatus")}\` with \`{ collection_slug }\`: jobs in flight and recent failures across a collection, and \`cancellable_pending\`.
- \`${TOOL("getStaleness")}\` with \`{ collection_slug, collection_id }\`: target locales whose translation is older than the source.
  An empty list also means the project does not track staleness.
  To refresh a stale locale, queue a new translation.
- \`${TOOL("dismissStaleness")}\` with \`{ collection_slug, collection_id, target_lng }\`: marks a stale locale as acknowledged.
  Do it only when the user says the old translation is fine.

## Cancel

- \`${TOOL("cancelJobs")}\` with \`{ ids: [...] }\`: cancels queued jobs by id.
  A running job is not stopped.
- \`${TOOL("cancelCollectionJobs")}\` with \`{ collection_slug }\`: cancels every queued job of a collection that the user may cancel.
  Ask the user first.
- Jobs queued by other users can be cancelled or run only with the manage-jobs right.

## Rules

- Never queue a translation the user did not ask for, and never for more documents or locales than they named.
- Ask the user before anything that spends money in bulk, publishes, or cancels other people's work.
- Translate field by field or edit translated text with the collection's own tools (\`update\` with a \`locale\`), not with this plugin.
- \`{ "error": "Forbidden" }\` means the user may not do this, and \`{ "error": "Not found" }\` that they cannot see the document or job: tell the user and do not retry.
- Finish with what was queued: documents, locales, job ids, and whether it will publish.
`,
};
