## Task — a request cannot ask for everything

### Scope

Three limits and one default, gathered because each is small and none has a home of its own.

A request may name any number of documents, and "select all" names however many the caller can
read. A body may be any size, in any format. Work already running is stopped as readily as work
still waiting, although the money for it is already spent. And the prefix every route hangs under is
written in twelve places.

In:

- The most documents one request may queue, as a setting with a default, refused above it.
- A ceiling on the request body, and a refusal of anything that is not JSON, before it is parsed.
- Work that has started is not cancelled, and the answer says which runs those were.
- The default prefix moves to `/translator`, and stops being written once per route.

Out:

- **Reading `isPublic` before passing an error's message out.** The reason is recorded below; it
  would make every refusal less useful and guards nothing.
- Any change to who may do what. That was the previous two steps.
- `README.md`. Proposed text comes with this step; the owner edits their own docs.

### Decisions

**The cap counts documents a request would queue, and refuses rather than truncates.** A caller who
names six hundred documents, or asks for every document in a collection of six hundred, is told the
number and the limit. Truncating was rejected: the caller would believe the rest was queued and
never learn otherwise, which is the failure a limit exists to prevent. The cap applies to "select
all" as well as to a named list, because the work is identical once the ids are resolved and the
unbounded case is the one worth bounding.

**The body limit and the format check live in a wrapper, beside the two the routes already compose,
and they read the request's headers rather than its body.** Every route is already
`withAccessCheck(withErrorHandler(handler))`, so a third layer joins them and no handler changes.

Reading the body in the wrapper and handing it on was tried and rejected during the work. It is the
stricter answer — it would bound the bytes actually taken, not the bytes declared — but a body is
read once, so the handler would have to receive it, which changes the one type every route and every
stubbed route in this package's client tests is written against. What it buys over the header check
is one case: a caller who declares no length, or lies about it. Every caller here is a signed-in
member of the host's own panel, because a request with no user is refused before any of this runs.
The cost is a type change across the package; the gain is against someone who already signed in. The
gap is named in the risk notes rather than closed at that price.

Checking inside each handler was also rejected: five copies of one rule, each running after the
handler had already been entered.

**A run that has started is not cancelled, and is named separately from one that was refused.** The
provider has been paid for work in flight, and stopping it buys nothing back while making what
finally lands less predictable. These are not the same as runs the caller may not touch, so they are
not reported in the same list: one means "not yours", the other means "too late". Folding them
together was rejected because the control has to say different things.

**A started run is one with a start and no settlement.** The records already carry both moments, so
nothing is added to say which runs are in flight.

**Withdrawn during the work: the cancel behaviour cannot be built at this layer.** Stopping names
run handles, and one queued job carries every locale of a handle; cancelling deletes that job and
announces every locale it still owed, because an answer withheld once the job row is gone can never
be given. So withholding a handle from the stop withholds its queued locales as well as the one a
worker holds, and a run whose first locale has begun stops being cancellable at all — measured on
the sandbox, a cancel over a run with one locale in flight and one still queued cleared neither.
Splitting them needs the job's remaining locales to shrink instead of the job being deleted, which
is a change to the runner's stop path rather than to the route. Two answers are open, and the choice
is the owner's: shrink the job, or keep today's behaviour and add to the answer which documents had
a locale in flight, so the caller is told what may still land. Nothing of this item is implemented;
criteria 8 and 9 are not verified.

**The default prefix is named once.** It is currently a literal in the settings and again as a
parameter default in each of eleven route factories, so moving it means moving it twelve times. The
route factories take the name from the settings instead. The rejected alternative was to delete the
parameter defaults: the tests that build one route at a time rely on them, and removing them would
rewrite fifteen test files for no gain.

**`/translator` rather than `/translate`.** The sibling plugins of this repository mount every route
under the plugin's own name, with no say in it. Matching that now costs one changed default in a
line that is not yet released; matching it later would move every host's URLs. The setting itself
stays: a host that needs another prefix keeps it.

**`isPublic` is not consulted, and the note saying why replaces a claim that is half wrong.** The
current note says an error of this kind is "Payload's or this plugin's own" — this plugin throws none
of them, so it is always Payload's. Of the thirty error classes Payload ships, not one sets the flag;
its refusals and its not-founds carry translated, user-facing text and leave the flag unset. Reading
it would collapse every one of those into a generic sentence while guarding nothing, because there
is no message of this package's own to leak.

**New surface:** one setting with a default, one member on the cancel answer, one wrapper. Callers:
the two enqueue routes for the first, the admin control for the second, every route for the third.
The shape check fired on the setting, on the added answer member and on the wrapper's parameter; the
shapes compared are recorded above.

**Written contract:** the body wrapper owes callers what its signature cannot state — that a handler
behind it is never entered for a request whose headers describe something the route will not take,
and that a request carrying no body passes through untouched. That is what its tests pin.

**Escalate:** no.

**Proposed as two commits**, because these are two reasons to change the code and one message cannot
carry both: the two input limits together, and the prefix. The cancel behaviour was withdrawn.

### Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| 1 | Queueing more documents than the limit is refused, and nothing is queued. | Handler test naming one more than the limit. | The answer refuses, names the count and the limit, and the runner was not called. |
| 2 | Queueing exactly the limit is accepted. | The same test at the boundary. | The work is queued. |
| 3 | "Select all" over a collection larger than the limit is refused too. | The same test with the flag and a collection read that returns more. | Refused, and nothing queued. |
| 4 | The limit is a setting with a default, and a host may raise or lower it. | Unit test over the settings resolver, and one handler test at a custom limit. | The default is used when absent; a supplied value is honoured; a non-positive one is refused at config time. |
| 5 | A body that declares a length over the ceiling is refused before the handler runs. | Route test posting a body whose declared length exceeds the limit. | 413, and the handler was not called. |
| 6 | A body that is not JSON is refused before the handler runs. | Route test with another content type. | 415, and the handler was not called. |
| 7 | A route that carries no body is unaffected. | Existing tests for the read routes. | Unchanged and green. |
| 8 | A run that has started is not stopped, and is named as in flight. | Handler test over cancel with one started and one waiting run. | **Not verified — withdrawn**, see the decision above. |
| 9 | A run refused for want of a right is still reported as refused. | The existing cancel tests. | Unchanged and green. |
| 10 | Every route answers under the new prefix. | The test that boots the plugin and lists every registered path. | All eleven paths begin with the new prefix. |
| 11 | A host that sets its own prefix still gets it. | The existing settings test and one route test with an explicit prefix. | The supplied prefix is used. |
| 12 | The prefix is written in one place. | `grep -rn '"/translate' src --include="*.ts"` excluding tests. | One match, in the settings. |
| 13 | The package stays green and introduces no analyzer finding. | `bun run test`, `bun run check-types`, and a lint run over the changed files. | Tests and types pass; no finding introduced. |
| 14 | No file crosses a ceiling and none joins the frozen list. | The package's file-size test. | Passes unchanged. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–4 | must fail — there is no limit | **fail**: the list schema accepts any non-empty array and the setting does not exist. |
| 5–6 | must fail — the body is read unchecked in five places | **fail**: each handler calls the request's own JSON reader directly. |
| 7 | must pass — a "stays true" criterion | **pass**. |
| 8 | must fail — everything unsettled is stopped | **fail**: the cancel path takes every live run, started or not. |
| 9 | must pass — "stays true" | **pass**. |
| 10–12 | must fail — the prefix is `/translate`, in twelve places | **fail**. |
| 13–14 | must pass | **pass**: 3553 passed / 16 skipped, types clean, ceilings held. |

### Risk notes

- **Risk classification: medium.** No change to who may do what; the surface that changes is what a
  request may ask for and where it is answered. What makes it more than low is the prefix: it is the
  address every host's admin and every host's proxy uses.
- **The cap refuses a request a host may consider ordinary.** Five hundred documents is a guess
  borrowed from the sibling line. It is a setting so that a host can disagree, but the default will
  refuse somebody on the first day.
- **"Select all" now refuses where it used to work.** A collection that outgrew the limit stops
  being translatable in one request. The refusal names the number, so the limit can be raised
  deliberately rather than discovered.
- **The body limit trusts the declared length.** A caller who sends no `content-length`, or an
  untrue one, is not stopped by it, and the body is then read whole as before. Closing that needs
  the wrapper to read the body and hand it on, which is a change to the type every route in this
  package shares. Everyone who reaches these routes is signed in, so the case is a member of the
  host's own panel rather than a stranger.
- **Work already running stops being cancellable.** A host whose runs hang will have no way to clear
  them through this route; the records settle on their own when the runner reports, and a run whose
  record is stale is outside this step.
