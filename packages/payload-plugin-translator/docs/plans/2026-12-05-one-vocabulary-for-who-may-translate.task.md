## Task — one vocabulary for who may translate

### Scope

The plugin asks the host one question with nine names and takes one object with one method. The
sibling plugins of this repository ask four named questions and take four functions, one per
question. A host who runs both writes the translator's answer in a shape nothing else uses, and a
host who already keeps every plugin's rights in one place cannot hand the translator the entry it
has already written.

This step changes the shape of the question, not who may do what. The nine actions stay as the
routes' own vocabulary; they stop being the host's.

In:

- `TranslatorAccess`: four gates — `translate`, `translateInBulk`, `publish`, `manageJobs` —
  declared structurally so a gate made elsewhere satisfies it without this package naming, or
  depending on, where it came from.
- The map from the nine route actions to the gate each one asks, read in one place.
- `translateInBulk` on the route that queues a list; `translate` on the other ten.
- The channel a request arrived on, offered to every gate.
- `AccessGuard`, `AccessGuardRequest`, `AnyAccessGuard` and `TranslatorAction` leave the package
  entry point. `AnyAccessGuard` is deleted outright rather than kept for internal use: it stood as
  the default argument of both admin controls' constructors, granting every capability to a caller
  that named none, which is the decision this package refuses to make on a host's behalf. Both
  constructors now demand it.
- The two server-rendered admin controls, which today assemble three fields where a gate now needs
  a request.

Out:

- `publish` and `manageJobs` have no caller yet. They are declared here because a host writes all
  four at once and a second break to add two names is worse than one break that names them all;
  they are asked in the next step.
- The default route prefix. It is a published break of its own and belongs with the step that
  carries the other input limits.
- `README.md`. Proposed text comes with this step; the owner edits their own docs.
- Anything from the sibling package: no import, no dependency, no error class, no Local API wrapper.

### Decisions

**A gate takes a whole request, not the slice this package reads.** House style is to demand only
what a function touches, and today's `AccessGuardRequest` is exactly that: headers, user, payload.
It cannot stay. A gate written for the sibling plugins declares a full `PayloadRequest`, and a
parameter is satisfied by a wider argument, never a narrower one — so a slice makes every such gate
fail to compile against this package, which is the one thing this step exists to prevent. The cost
is real and lands in one place: the two admin controls assemble `{ user, headers, payload }` by hand
and must present a request instead.

Building a real one with `createLocalReq` was tried and rejected during the work. It resolves a
locale, initialises i18n and opens a transaction on every page render, to decide whether to draw a
button, and it drags all of that into the controls' tests, which had to grow a language
configuration before they could say anything about access. What a gate needs to answer "may this
person translate" is the caller and the instance to ask about them. The controls therefore present
what they have, asserted as a request once, in the single function where a control meets a gate.

**The nine actions stay, and one table maps them.** Each route names what it does, and that name is
what makes a route's intent readable where it is registered. The rejected alternative was to pass
the capability at each call site and delete the actions: it spreads a policy decision across eleven
files and throws away the finer vocabulary the package uses internally. One table beside the actions
keeps both, and the single function that asks a gate is its only reader.

**The channel is a field beside the request, not a property on it.** A host may reasonably want
translations from the admin panel only, and today nothing tells them how the caller arrived.
Payload stamps the strategy on every authenticated user, so the zero option — document
`user._strategy` and add nothing — is buildable; it was rejected because the mapping from strategy
names to cases is knowledge this package would then leave each host to rediscover.

A fourth value, `other`, carries every strategy this package does not recognise. Reading an unknown
one as a session was tried and rejected during the work: a host writes `channel === "session"` to
mean "from the panel only", so a strategy added by a host's own login plugin, or by a release later
than this one, would pass the very test written to exclude it. The panel is recognised by name
instead — Payload calls its own `local-jwt` — and what is not named is reported as not named. Putting it on the request instead was rejected because the request is
Payload's type. Nothing is refused by default: which channels may translate is the host's to write.

**Four gates are required, not optional.** A host who omits one gets a type error at the call, which
is the only moment the mistake is cheap. The rejected shape was optional members defaulting to
refusal, which turns a forgotten name into a silently closed route, and defaulting to admission,
which turns it into a silently open one.

**Placement.** `TranslatorAccess` and `TranslatorCapability` in `src/types/TranslatorAccess.types.ts`,
beside the action union they map onto. The map and the asking live where the asking already lives,
`server/shared/access/`. The channel is read where the request is first seen.

**New surface:** `TranslatorAccess`, `TranslatorCapability`, and a `channel` member on the gate's
argument. Callers: the plugin's options and the one function that asks a gate. The shape check fired
on the replaced published type, on the added member and on the optionality question; the shapes
compared are recorded above.

**Written contract:** `TranslatorAccess` owes callers what its signature cannot state — that every
route asks exactly one of the four, and which. That is what the map and its test pin.

**Escalate:** no. The vocabulary is the owner's decision, already taken; this step builds it.

### Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| 1 | A record of four gates is accepted where the plugin's options ask for access. | `bun run check-types` over a fixture passing four plain functions. | Types pass. |
| 2 | A gate written against a full Payload request is accepted. | The same check with a gate declared `(args: { req: PayloadRequest }) => Promise<boolean>`. | Types pass, with no cast and no import from another plugin. |
| 3 | A record missing a gate is refused. | The same check with three of the four. | Types fail, naming the missing member. |
| 4 | Every route asks exactly one gate, and the list of which is pinned. | Unit test over the action-to-capability map, asserting one entry per action. | The map covers all nine actions and no more. |
| 5 | Queuing a list asks `translateInBulk`; the other ten routes ask `translate`. | Unit test per route through the registration, with a record whose gates record which was asked. | Only the list route asks `translateInBulk`. |
| 6 | A refused gate answers 403 and the handler never runs. | Existing route tests, with the guard replaced by the new shape. | 403 and the handler is not called. |
| 7 | A request with no user is still refused before any gate is asked. | The existing anonymous-caller test. | 401, and no gate was called. |
| 8 | Every gate is told the channel the caller arrived on, and an unrecognised way in is never reported as a panel session. | Unit test over the three named strategies, an unknown one, an absent one, and one named after a member of `Object.prototype`. | `session`, `api-key` and `mcp` are reported for the names Payload sets; every other input reports `other`. |
| 9 | The two admin controls still hide themselves from a caller who may not translate. | Component test for each, with a refusing record. | Neither renders. |
| 10 | The four removed names are gone from the package entry point. | `grep -nE "AccessGuard|AnyAccessGuard|TranslatorAction" src/index.ts`. | No match. |
| 11 | The package stays green and introduces no analyzer finding. | `bun run test`, `bun run check-types`, and a two-run lint delta against this step's base commit. | Tests and types pass; the delta reports nothing introduced. |
| 12 | No file crosses a ceiling and none joins the frozen list. | The package's file-size test. | Passes unchanged. |
| 13 | Neither admin control can be built without being told who may use it. | Type-level pin on both constructors, plus a run of `check-types` with the argument made optional again. | Both refuse the missing argument; making it optional leaves the pin's directive unused, which fails the check. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–3 | must fail — the option takes one object with one method | **fail**: the options declare `access: AccessGuard`, so a record of functions is rejected and a missing member cannot be reported. |
| 4–5, 8 | must fail — neither the map nor the channel exists | **fail**. |
| 6–7 | must pass — "stays true" criteria | **pass**: the route tests and the anonymous-caller test are green today. |
| 9 | must pass — "stays true" | **pass**: both controls return null when the guard refuses. |
| 10 | must fail — all four are exported | **fail**: they are named on three consecutive lines of the entry point. |
| 11–12 | must pass | **pass**: 3521 passed / 16 skipped, types clean, ceilings held. |

### Risk notes

- **Risk classification: high.** A published type is replaced, every host that passes `access` must
  rewrite it, the change reaches twenty-five source files and thirty test files, and what it governs
  is who may spend a paid provider's budget and write to documents.
- **The widening is the part to watch.** Asking a gate from a React server component means building
  a request it assembled rather than one Payload built. A gate reading the caller and the instance
  answers the same in both places; a gate reading past them — the locale, the i18n — sees less in a
  control than at a route and may answer differently, so a control could hide from someone a route
  would admit. The controls' own tests hold the answers they give, and the assembling says so where
  it happens.
- **Two gates arrive with no caller.** `publish` and `manageJobs` are written by the host in this
  step and asked in the next. Between the two, a host reading the options could believe a right is
  enforced that is not yet. The next step is named in the same release.
- **The nine actions become internal.** A host branching on the action loses that. No branch on the
  action exists in either sample app or in the documented example, so the loss is a capability
  nobody took up rather than behaviour anybody relies on.
