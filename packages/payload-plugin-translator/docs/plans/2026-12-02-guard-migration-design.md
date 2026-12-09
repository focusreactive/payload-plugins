# Moving the translator onto the guard

Status: implemented in 0.20.0.

## Goal

The translator acts on documents, spends a paid provider's budget and runs background jobs.
Every one of those actions must be bounded by two things the project controls: a capability granted in its access policy, and the requesting user's own Payload rights on each document and locale.
There must be no path where a missing user means full access.

## Capabilities

The plugin is built with `createGuardedPlugin` and declares four capabilities.

- `translate`: translate one document or one field, read status and staleness, run or cancel one's own jobs.
- `translateInBulk`: queue more than one document in one request, including "select all", and cancel one's own jobs across a collection.
- `publish`: publish the target locale after translating it.
- `manageJobs`: run or cancel jobs that other users queued.

The split follows what costs money or changes what the public sees.
Translating one document is the everyday action; queueing many is a budget decision; publishing is a content decision; touching other people's jobs is an operator's job.
`access` is required and has no default, so the old `AccessGuard`, `AnyAccessGuard` and `basePath` options are removed.

## Endpoints

All routes come from `guard.endpoint` under `/translator/`, each with the narrowest capability.
`run` and `cancel-by-collection` take their argument in the JSON body instead of the path.
The guard answers anonymous callers with 401, users of another auth collection and users without the capability with 403, and refuses a body that is not JSON.

## Per-document rights

A capability only says who may act at all.
Each operation also asks Payload, as the requesting user, for read on the source locale and update on the target locale, plus the publish right when it publishes.
Reads and writes go through the guard's `caller`, so collection and field access apply to every write.
Status reads return only documents the caller may read.

## Jobs

A job stores the id and collection of the user who queued it.
When it runs, the plugin loads that user again, checks that they are still an admin-panel user holding `translate` (and `publish` when the job publishes), and writes through a caller built for them.
A job whose user is gone, has lost a right, or that names no user writes nothing.
Running or cancelling a job needs that it is the caller's own, or `manageJobs`, and in both cases update on the job's document.
A job that has given up is never revived, so its budget is not spent twice.
Custom runners implement `findByIds` so the endpoints can check each job before acting on it.

## Machine callers

Auto-translate runs inside a save and acts as the admin-panel user who saved.
A save with no user, or by a user without `translate`, queues nothing; a saver without `publish` queues translations that stay drafts.
Payload's own `GET /api/payload-jobs/run` is guarded by the project's `jobs.run` gate, and every translation job it runs still acts as its stored requester.

## Owned collection

The provenance sidecar is created with `guard.collection`, so create, update and delete are refused for every user over every API.
The plugin reads and writes it through `system(reason)`; who may read it is the project's policy entry.

## Caps

- `maxDocumentsPerRequest` (default 500) bounds one enqueue, whether ids are listed or "select all" is used.
- One cancel names at most 100 ids.
- A field value sent to the provider is at most 256 KB.
- The guard bounds the request body.
