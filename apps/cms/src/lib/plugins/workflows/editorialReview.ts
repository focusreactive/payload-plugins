import { type CallerCondition, defineWorkflow } from "@focus-reactive/payload-plugin-workflows";

import type { User } from "@/payload-types";

const REVIEWER_ROLES: User["role"][] = ["admin", "user"];

const notAuthor: CallerCondition = ({ actor, fields }) => actor.id !== fields.author;

export const editorialReview = defineWorkflow({
  name: "editorial-review",
  title: { en: "Editorial review", es: "Revisión editorial" },
  description: {
    en: "Draft, review and approve a page or post before it is published.",
    es: "Redactar, revisar y aprobar una página o entrada antes de publicarla.",
  },
  collections: ["page", "posts"],
  initialStage: "drafting",
  fields: [
    {
      name: "author",
      type: "user",
      title: { en: "Author", es: "Autor" },
      initialValue: ({ actor }) => actor.id,
    },
    { name: "reviewer", type: "user", title: { en: "Reviewer", es: "Revisor" } },
    { name: "decision", type: "string" },
    { name: "reason", type: "text", title: { en: "Reason", es: "Motivo" } },
  ],
  stages: [
    {
      name: "drafting",
      title: { en: "Drafting", es: "Redacción" },
      assignee: "author",
      actions: [
        {
          name: "submit",
          title: { en: "Submit for review", es: "Enviar a revisión" },
          status: "done",
        },
      ],
      transitions: [{ name: "to-review", to: "review" }],
    },
    {
      name: "review",
      title: { en: "Review", es: "Revisión" },
      guards: [
        {
          name: "hold-publish",
          title: {
            en: "A reviewer must approve it first.",
            es: "Un revisor debe aprobarlo primero.",
          },
          operations: ["publish"],
        },
      ],
      assignee: "reviewer",
      roles: REVIEWER_ROLES,
      actions: [
        { name: "reset", when: () => true, set: { decision: null, reason: null } },
        {
          name: "claim",
          title: { en: "Take this review", es: "Tomar esta revisión" },
          filter: ({ actor, fields }) => !fields.reviewer && actor.id !== fields.author,
          set: ({ actor }) => ({ reviewer: actor.id }),
        },
        {
          name: "approve",
          title: { en: "Approve", es: "Aprobar" },
          status: "done",
          agents: "deny",
          filter: notAuthor,
          set: { decision: "approved" },
        },
        {
          name: "reject",
          title: { en: "Request changes", es: "Solicitar cambios" },
          status: "done",
          filter: notAuthor,
          params: [
            {
              name: "reason",
              type: "text",
              title: { en: "Reason", es: "Motivo" },
              required: true,
            },
          ],
          set: ({ params }) => ({ decision: "rejected", reason: params.reason }),
        },
      ],
      transitions: [
        { name: "approved", to: "approved", when: ({ fields }) => fields.decision === "approved" },
        { name: "back", to: "drafting", when: ({ fields }) => fields.decision === "rejected" },
      ],
    },
    { name: "approved", title: { en: "Approved", es: "Aprobado" } },
  ],
});
