import {
  type AdminKitOptions,
  breakdown,
  contentHealth,
  custom,
  heatmap,
  metric,
  metrics,
  photoCard,
  queue,
  quickActions,
  rankedList,
  recent,
  recordList,
  scheduled,
  stale,
  timeSeries,
  viewerList,
} from "@focus-reactive/payload-plugin-admin-kit";

import { dark, light } from "./lib/adminKit/tokens";

const icon = (name: string) => `/components/admin/icons#${name}`;

const widgets = {
  pagesUpdated: metric({
    label: "Pages updated",
    collection: "pages",
    date: "updatedAt",
    compare: "previous-period",
    icon: icon("PageIcon"),
    link: "list",
  }),
  newPages: metric({
    label: "New pages",
    collection: "pages",
    date: "createdAt",
    compare: "previous-period",
    spark: true,
    icon: icon("ContentIcon"),
  }),
  inReview: metric({
    label: "In review",
    collection: "pages",
    where: { _status: { equals: "draft" } },
    icon: icon("ReviewIcon"),
    link: { preset: "Pages in review" },
  }),
  articles: metric({
    label: "Articles",
    collection: "articles",
    date: "createdAt",
    compare: "previous-period",
    icon: icon("ArticleIcon"),
  }),
  band: metrics({
    label: "At a glance",
    items: ["pagesUpdated", "newPages", "inReview", "articles"],
  }),
  pagesOverTime: timeSeries({
    label: "Pages over time",
    collection: "pages",
    date: "createdAt",
    compare: "previous-period",
  }),
  pageStatus: breakdown({
    label: "Pages by status",
    collection: "pages",
    groupBy: "_status",
    form: "segmented",
  }),
  team: breakdown({
    label: "Team by role",
    collection: "users",
    groupBy: "roles",
    form: "bars",
    top: 2,
    rest: true,
    roles: ["admin"],
  }),
  busiest: rankedList({
    label: "Most edited collections",
    description: "Saves recorded by the audit log",
    collection: "audit-events",
    date: "occurredAt",
    groupBy: "target.slug",
    top: 5,
    roles: ["admin"],
  }),
  drafts: recordList({
    label: "Page drafts",
    linkLabel: "View drafts",
    collection: "pages",
    where: { _status: { equals: "draft" } },
    sort: "-updatedAt",
    limit: 5,
    row: { title: "title", meta: "slug", status: "_status", aside: "date" },
  }),
  people: recordList({
    label: "Newest team members",
    linkLabel: "View team",
    collection: "users",
    sort: "-createdAt",
    limit: 4,
    row: {
      title: "title",
      meta: "email",
      status: { field: "roles", tones: { admin: "accent", editor: "positive" } },
      glyph: "person",
    },
    roles: ["admin"],
  }),
  review: queue({
    label: "Pages in review",
    linkLabel: "View queue",
    queue: "review",
    limit: 4,
    row: { title: "title", meta: "slug" },
    lateAfterHours: 72,
  }),
  health: contentHealth({
    label: "Content health",
    checks: [
      {
        label: "Pages without an SEO title",
        collection: "pages",
        where: { seoTitle: { exists: false } },
      },
      {
        label: "Pages without a meta description",
        collection: "pages",
        where: { metaDescription: { exists: false } },
      },
      { label: "Images without a title", collection: "media", where: { title: { exists: false } } },
    ],
  }),
  create: quickActions({ label: "Quick create", collections: ["pages", "articles", "media"] }),
  latestImage: photoCard({
    label: "Latest image",
    eyebrow: "Library",
    load: async ({ req }) => {
      const images = viewerList(req, { collection: "media" });
      const {
        docs: [doc],
      } = await images.rows({ sort: "-createdAt", limit: 1, depth: 0 });
      if (!doc) {
        return undefined;
      }
      return {
        title: String(doc.title ?? doc.alt ?? doc.id),
        href: images.documentHref(doc.id as number),
        ...(doc.url ? { image: { src: String(doc.url), alt: String(doc.alt ?? "") } } : {}),
      };
    },
  }),
  rhythm: heatmap({ label: "When pages are created", collection: "pages", date: "createdAt" }),
  activity: recent({ label: "Recent activity", collections: ["pages", "articles"], limit: 6 }),
  upcoming: scheduled({ label: "Scheduled publishing", collections: ["pages"] }),
  untouched: stale({ label: "Stale content", collections: ["pages", "articles"], days: 30 }),
  perDay: custom({
    label: "Pages per day",
    Component: "/components/admin/PagesPerDayWidget#PagesPerDayWidget",
    minWidth: "medium",
  }),
} satisfies NonNullable<AdminKitOptions["dashboard"]>["widgets"];

const options: AdminKitOptions = {
  queues: {
    review: {
      collection: "pages",
      preset: "Pages in review",
      label: "In review",
      icon: icon("ReviewIcon"),
    },
  },
  views: {
    team: {
      path: "/team-overview",
      Component: "/components/admin/TeamOverviewView#TeamOverviewView",
      label: "Team overview",
      icon: icon("TeamIcon"),
    },
  },
  sidebar: {
    hidden: ["members"],
    sections: [
      {
        title: "Content",
        groups: [
          {
            label: "Pages",
            icon: icon("ContentIcon"),
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true, icon: icon("PageIcon") },
              { collection: "articles", icon: icon("ArticleIcon") },
              { collection: "playground", label: "Sandbox", icon: icon("SandboxIcon") },
              { collection: "blocks-lab", icon: icon("SandboxIcon") },
            ],
          },
          {
            label: "Library",
            icon: icon("LibraryIcon"),
            entries: [
              { collection: "media", icon: icon("MediaIcon") },
              { collection: "presets", icon: icon("PresetsIcon") },
            ],
          },
        ],
      },
      {
        title: "Administration",
        roles: ["admin"],
        groups: [
          {
            label: "Team",
            icon: icon("TeamIcon"),
            entries: [{ view: "team" }],
          },
          {
            label: "System",
            icon: icon("SystemIcon"),
            collapsible: false,
            entries: [
              { collection: "workflow-instances", icon: icon("WorkflowIcon") },
              { collection: "audit-events", icon: icon("AuditIcon") },
              { collection: "payload-mcp-api-keys", icon: icon("KeyIcon") },
            ],
          },
        ],
      },
    ],
  },
  branding: {
    titleSuffix: "– Dev",
    favicon: "/admin-kit/favicon.svg",
    logo: { src: "/admin-kit/logo.svg", alt: "Dev Site" },
    icon: { src: "/admin-kit/icon.svg", alt: "Dev Site" },
    login: {
      image: { src: "/admin-kit/login.svg", alt: "Dev Site admin" },
      tagline: "The plugin sandbox. Sign in with a seeded user.",
    },
    tokens: { light, dark },
    fonts: {
      display: "Georgia, 'Times New Roman', serif",
      body: "system-ui, -apple-system, 'Segoe UI', sans-serif",
      mono: "ui-monospace, Menlo, monospace",
    },
    radius: { s: 6, m: 10, l: 16 },
  },
  search: {
    sources: [
      { collection: "pages", fields: ["title", "slug"], subtitle: "slug" },
      { collection: "articles", fields: ["title"] },
      { collection: "media", fields: ["alt", "title"], title: "alt" },
      { collection: "users", fields: ["title", "email"], subtitle: "email", roles: ["admin"] },
    ],
  },
  create: {
    collections: ["pages", "articles", "media", { collection: "users", roles: ["admin"] }],
  },
  lists: { pages: { chips: { presets: ["Pages in review", "Published pages"] } } },
  settings: {
    entries: [
      {
        collection: "users",
        description: "Accounts and roles of the people who use this admin",
        icon: icon("UsersIcon"),
        roles: ["admin"],
      },
      {
        global: "header",
        label: "Site header",
        description: "Navigation links shown on every page",
        icon: icon("HeaderIcon"),
        roles: ["admin", "editor"],
      },
      {
        global: "footer",
        label: "Site footer",
        description: "Links and legal line under every page",
        icon: icon("HeaderIcon"),
        roles: ["admin", "editor"],
      },
    ],
  },
  dashboard: {
    header: {
      default: {
        eyebrow: "Dev Site",
        title: "Today",
        description: "What changed and what needs you.",
      },
      admin: {
        eyebrow: "Dev Site · Admin",
        title: "Overview",
        description: "Content, people and activity.",
      },
    },
    widgets,
    layouts: {
      admin: [
        { widget: "band", width: "full" },
        { widget: "pagesOverTime", width: "large" },
        { widget: "review", width: "small" },
        { widget: "pageStatus", width: "small" },
        { widget: "team", width: "small" },
        { widget: "busiest", width: "small" },
        { widget: "activity", width: "medium" },
        { widget: "people", width: "medium" },
        { payloadWidget: "workflows-plugin", width: "full" },
      ],
      editor: [
        { widget: "band", width: "full" },
        { widget: "review", width: "medium" },
        { widget: "drafts", width: "medium" },
        { widget: "upcoming", width: "small" },
        { widget: "health", width: "small" },
        { widget: "untouched", width: "small" },
        { widget: "latestImage", width: "large" },
        { widget: "create", width: "small" },
        { payloadWidget: "workflows-plugin", width: "full" },
      ],
      default: [
        { widget: "band", width: "full" },
        { widget: "create", width: "medium" },
        { widget: "activity", width: "medium" },
        { payloadWidget: "workflows-plugin", width: "full" },
      ],
    },
  },
};

// ADMIN_KIT_STOCK=1 compares against stock Payload; the views stay, because the policy has a gate for each.
export const adminKitOptions: AdminKitOptions = process.env.ADMIN_KIT_STOCK
  ? { views: options.views }
  : options;
