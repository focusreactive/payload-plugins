"use client";

import "./WorkflowIndicator.css";

import { Drawer, useDocumentEvents, useDrawerSlug, useModal } from "@payloadcms/ui";

import { holdLead, userIdsIn, waitingOnText, type People, type T } from "../shared/format";
import { indicatorOf, type Indicator, type RunTone } from "../shared/indicator";
import { useCanView, usePeople } from "../shared/useWorkflowsApi";
import { useWorkflowsT } from "../shared/useWorkflowsT";
import { useWorkflowState } from "./useWorkflowState";
import { WorkflowDrawerBody } from "./WorkflowDrawer";

/** The button's tone, and its full accessible name. */
const describe = (
  indicator: Exclude<Indicator, { kind: "none" }>,
  people: People,
  t: T
): { label: string; tone: RunTone } => {
  const open = t("indicatorOpen");
  if (indicator.kind === "idle") {
    const { finished, publish } = indicator;
    // A completed run names where it ended ("✓ Approved"), or, when it lets the next publish
    // through, says so; publishing that needs a workflow first asks for it; else neutral.
    if (finished?.status === "completed") {
      const completed = t("indicatorCompletedIn", {
        title: finished.title,
        stage: finished.stage.title,
      });
      if (publish === "unapproved") {
        // Ended without approval: publishing needs a new run, as with none.
        return {
          label: `${t("indicatorLabel")}: ${completed}. ${t("publishUnapproved")} ${t("publishRequired")}. ${open}`,
          tone: indicator.tone,
        };
      }
      let note = "";
      if (publish === "ready") {
        note = ` ${t("publishReady")}.`;
      } else if (publish === "used") {
        note = ` ${t("publishUsed")}`;
      }
      return { label: `${t("indicatorLabel")}: ${completed}.${note} ${open}`, tone: "success" };
    }
    const summary = finished
      ? t("indicatorAborted", { title: finished.title })
      : t("indicatorNone");
    const required = publish === "required" ? ` ${t("publishRequired")}.` : "";
    return {
      label: `${t("indicatorLabel")}: ${summary}.${required} ${open}`,
      tone: indicator.tone,
    };
  }
  const { view, tone, waitsOnMe, more } = indicator;
  let waiting: string;
  if (view.stuck) {
    waiting = t("indicatorStuck");
  } else if (waitsOnMe) {
    waiting = t("indicatorWaitingYou");
  } else {
    const who = waitingOnText(view.waitingOn, people, t);
    waiting = who ? t("indicatorWaitingOn", { who }) : t("indicatorWaitingAnyone");
  }
  const heldOps = [...new Set(view.guards.flatMap((guard) => guard.operations))];
  const held = !view.stuck && heldOps.length > 0 ? ` ${holdLead(heldOps, t)}` : "";
  const extra = more > 0 ? ` ${t("indicatorMore", { count: more })}` : "";
  return { label: `${view.title}: ${view.stage.title}, ${waiting}.${held} ${open}${extra}`, tone };
};

/** Lucide's `workflow` glyph, drawn like the other header actions' icons. */
const WorkflowGlyph = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="2"
    viewBox="0 0 24 24"
    width="16"
  >
    <rect height="8" rx="2" width="8" x="3" y="3" />
    <path d="M7 11v4a2 2 0 0 0 2 2h4" />
    <rect height="8" rx="2" width="8" x="13" y="13" />
  </svg>
);

const IndicatorBody = ({
  collection,
  id,
  refreshKey,
}: {
  collection: string;
  id: string;
  refreshKey: unknown;
}) => {
  const { t } = useWorkflowsT();
  const { openModal, isModalOpen } = useModal();
  const drawerSlug = useDrawerSlug("workflow");
  const controls = useWorkflowState(collection, id, refreshKey);
  const { state, error, reload } = controls;
  const people = usePeople(userIdsIn(state?.instances ?? []));
  const isOpen = isModalOpen(drawerSlug);

  let indicator: Indicator | null = null;
  if (state) {
    indicator = indicatorOf(state, people.me);
  } else if (error) {
    indicator = { kind: "idle", tone: "error" };
  }
  // Nothing to say (or still loading): no button. An open drawer stays until it is closed.
  if ((!indicator || indicator.kind === "none") && !isOpen) {
    return null;
  }
  const shown: Exclude<Indicator, { kind: "none" }> =
    indicator && indicator.kind !== "none" ? indicator : { kind: "idle", tone: "neutral" };
  const failed = !state && Boolean(error);
  const look = failed
    ? {
        label: `${t("indicatorLabel")}: ${t("indicatorFailed")}. ${t("indicatorOpen")}`,
        tone: "error" as const,
      }
    : describe(shown, people, t);

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={look.label}
        className="workflows-indicator"
        data-tone={look.tone}
        onClick={() => {
          void reload();
          openModal(drawerSlug);
        }}
        title={look.label}
        type="button"
      >
        <WorkflowGlyph />
        <span aria-hidden="true" className="workflows-indicator__badge" />
      </button>
      <Drawer className="workflows-drawer-modal" gutter={false} Header={null} slug={drawerSlug}>
        <WorkflowDrawerBody drawerSlug={drawerSlug} people={people} {...controls} />
      </Drawer>
    </>
  );
};

const Offered = (props: { collection: string; id: string; refreshKey: unknown }) =>
  useCanView() ? <IndicatorBody {...props} /> : null;

/**
 * The header action of a document under a workflow. A drawer, not a page: the document form and
 * its unsaved changes stay as they are. The header sits outside the document's providers, so a
 * save is heard through Payload's document events.
 */
export const WorkflowIndicator = ({ collection, id }: { collection: string; id: string }) => {
  const { mostRecentUpdate } = useDocumentEvents();
  const saved =
    mostRecentUpdate?.entitySlug === collection && String(mostRecentUpdate.id) === id
      ? mostRecentUpdate.updatedAt
      : undefined;
  return <Offered collection={collection} id={id} refreshKey={saved} />;
};
