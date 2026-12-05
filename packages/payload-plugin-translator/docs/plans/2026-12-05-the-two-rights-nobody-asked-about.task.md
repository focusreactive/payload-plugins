## Task — the two rights nobody asked about

### Scope

A host now answers four questions about the translator, and two of the four answers are read by
nothing. `publish` is written and ignored: a caller asks for a translation that publishes the target
locale, and the only right checked is the one that lets them translate at all. `manageJobs` is
written and ignored: a caller may cancel or re-run work someone else queued, provided they can edit
the document it translates.

Both are decided by what a request asked for rather than by which route it arrived on, which is why
neither is asked at the door.

In:

- The enqueue handler asks `publish` when, and only when, the request asked for publication.
- Acting on a run asks `manageJobs` when, and only when, the run was queued by someone else.
- One way to ask a capability directly, since the existing one answers about route actions.
- The note explaining why two capabilities are missing from the action table, which stops being
  true once they have callers.

Out:

- Re-asking `publish` when a queued job finally runs. The window and the reason are recorded below.
- The task runner's own contract. Which runs exist and who queued them is answered from this
  plugin's records, which already hold it; a method on a contract third parties implement is not
  this step's to add, and was rejected for this same question before.
- Any change to what the four capabilities mean, or to which route asks which of the first two.

### Decisions

**A capability is asked through one function, and the route's action keeps its own.** Asking a gate
has had exactly one home since the capabilities landed, and the reason holds: a second caller that
reaches into the record would make "which gate answered" a question with two answers. The action
lookup becomes the thin half — it resolves an action to a capability and asks. The rejected
alternative was to widen the existing function to take an action or a capability, which makes every
caller's argument ambiguous at a glance and puts a type union where a second name costs nothing.

**`publish` is asked at the door of the work, not at the door of the route.** The same route means
two different things depending on one field in the body, so the question cannot be answered before
the body is parsed. The rejected alternative was a separate route for publishing translations: it
doubles the surface, and the flag would still have to be refused on the other route.

**`publish` is asked once, when the work is queued, and not again when it runs.** Asking again at
execution would close a window — a right revoked between queueing and running — and the cost is
that a gate is a host's function of a request, and a background job has none. Building one for the
rebuilt requester is exactly the shape rejected a step earlier for the admin controls, and here it
would run inside a worker rather than a render. What survives is the check that already runs at
execution: the requester must still be able to write the document, in the target locale, or nothing
is written. The window is named in the risk notes rather than closed quietly.

**Acting on someone else's run needs `manageJobs`; acting on your own does not.** A run already
records who asked for it, and the records already carry that to the point of decision — the
assignment a caller is checked against holds `startedBy`, and one route already refuses a run that
names nobody. The rejected alternative was to require `manageJobs` for every cancel: it would make
the everyday case — stopping work you just started — need an operator's right, and `translate`
already had to be granted for the run to exist.

**The document check stays, and both conditions must hold.** Owning a run does not grant editing the
document it writes to, and holding `manageJobs` does not either. The two questions are independent
and both are asked.

**A run that names nobody belongs to nobody, which is what the operator's right is for.** The
records allow an absent requester, and a save with no actor behind it produces one, so these exist
in the ordinary course. Reading absence as "belongs to everyone" would hand such a run to anyone
holding `translate`. Refusing it to everyone was tried first and rejected during the work: it leaves
work that nothing can clear, forever, on any project where documents are saved without a user. The
right to act on what is not yours is exactly the answer. Starting such a run on demand stays
refused, by the route that already refuses it, because there is nobody to run it as.

**Placement.** The capability ask sits beside the action ask, in the access module. The `publish`
question sits in the enqueue handler, where the parsed body is. The ownership question sits in the
function that already splits runs by whether the caller may act on them, so a caller gains nothing
by calling a different one.

**New surface:** one function to ask a capability, and `access` reaching the enqueue handler and the
run split. Callers: the enqueue handler and the run split for the first; the two routes that already
construct each for the second. The shape check fired on the added parameter; `access` joins the
configuration each unit already takes rather than becoming a fourth positional argument, because the
house limit on parameters is already at its edge on these constructors and a dependency belongs with
the others.

**Written contract:** the run split owes callers what its signature cannot state — that a run is
authorised only when both questions pass, and that an unnamed requester never passes. That is what
its tests pin.

**Escalate:** no. Two questions asked where the answers already are, in one module.

### Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| 1 | Queueing a translation that publishes asks `publish`. | Unit test through the enqueue handler with `publish_on_translation: true` and a record whose gates record what was asked. | `publish` was asked. |
| 2 | Queueing a translation that does not publish never asks `publish`. | The same test without the flag. | `publish` was not asked, and the work is queued. |
| 3 | A caller refused `publish` cannot queue a publishing translation. | The same handler with `publish: () => false` and the flag set. | The response refuses, and nothing was queued. |
| 4 | A caller refused `publish` can still queue an ordinary translation. | The same record without the flag. | The work is queued. |
| 5 | Cancelling a run you queued yourself does not ask `manageJobs`. | Unit test over the run split with a run whose requester is the caller. | The run is authorised and `manageJobs` was not asked. |
| 6 | Cancelling a run someone else queued asks `manageJobs`, and is refused without it. | The same test with another requester, once granting and once refusing. | Granted authorises; refused does not. |
| 7 | Holding `manageJobs` does not bypass the document check. | The same test with `manageJobs` granted and the document unreadable. | The run is refused. |
| 8 | A run that names no requester is nobody's: refused without the operator's right, and clearable with it. | The same test with an absent requester, once without `manageJobs` and once with. | Refused without; authorised with. |
| 9 | Both routes that act on runs get the same answer. | Route tests for cancel and for run-on-demand with another caller's run. | Both refuse without `manageJobs`. |
| 10 | The note about which capabilities the action table omits says something true. | Read it. | It no longer claims these two have no caller. |
| 11 | The package stays green and introduces no analyzer finding. | `bun run test`, `bun run check-types`, and a lint run over the changed files. | Tests and types pass; no finding introduced. |
| 12 | No file crosses a ceiling and none joins the frozen list. | The package's file-size test. | Passes unchanged. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–4 | must fail — the handler never sees the gates | **fail**: the enqueue handler takes no access, and the flag reaches the work unchecked. |
| 5–9 | must fail — the split asks only about the document | **fail**: the run split takes no access and ignores the requester it is handed. |
| 10 | must fail — the note says both are asked elsewhere | **fail**: it claims each is asked inside a handler, and neither is. |
| 11–12 | must pass | **pass**: 3533 passed / 16 skipped, types clean, ceilings held. |

### Risk notes

- **Risk classification: high.** It decides who may publish and who may stop someone else's work,
  and a wrong answer either blocks an editor or publishes without the right.
- **A right revoked after queueing still publishes.** `publish` is asked when the work is queued.
  Between then and the run, a host may revoke it, and the queued work publishes anyway. What still
  holds at execution is the document check: the requester must be able to write that locale. Closing
  the window needs a host's gate called from a worker, where no request exists.
- **Every unit that builds the enqueue configuration or the run split must now supply access.** Any
  that is missed stops compiling rather than silently granting, because the member is required.
- **Owning a run is decided from this plugin's own records.** A host that deletes those records
  loses the ownership half; the document half still answers, and the routes already treat a run
  whose record is gone as absent.
- **`publish` does not govern every publication.** Auto-translate decides on its own whether the
  translations it queues publish, and asks nothing: the editor's save is what authorises that work,
  which is a decision this package took before and did not reopen here. A host reading the four
  names could expect `publish` to cover it. It covers what a caller asks for through a route.
