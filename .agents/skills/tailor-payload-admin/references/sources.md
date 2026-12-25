# Sources

Check every source below and report on each one, including those you couldn't find. The lead can then see what your conclusions rest on.

| Source | Where to look | What you can learn |
|---|---|---|
| The code | Payload config, collections, globals, access rules, custom admin components, seed data, project docs | Roles and what each may do, statuses that form a process, what's already customised |
| The client's Slack channel and its canvases | Slack tools; find the channel name in the repo or ask | Requests, complaints, how often a task comes up, the client's own words |
| Company knowledge graph | The `kg:ask` skill | Decisions, who does what, earlier requests about the admin |
| Calls | Meeting tools such as Granola, or the knowledge graph | How editors describe their day |
| Sales documents | The deal folder or RFP, if the lead shares it | What was promised, and which roles and processes the client named |
| The previous CMS | `.migration/` in the repo, or the old admin if you can open it | What editors are used to, and what they call things |
| Editing history | Versions, `createdBy` and `updatedBy` fields, audit log events; local or staging database only | Who edits what, and how often |
| The editors | The interview questions in [findings.md](findings.md) | Whatever the other sources don't tell you |

Add anything else the repo points to, such as a Figma file or a support inbox.

For each source, write down:

- **Found:** where it is and how much there is, for example "14 calls since September".
- **Not found:** what you tried, for example "no Slack tool in this session". The lead may be able to help.

If the lead removes a source, don't read it. Record the reason so that a later run doesn't add it back.
