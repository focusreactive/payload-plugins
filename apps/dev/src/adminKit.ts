import {
  type AdminKitOptions,
  breakdown,
  contentHealth,
  custom,
  heatmap,
  kitIcon,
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

const widgets = {
  pagesUpdated: metric({
    label: "Pages updated",
    collection: "pages",
    date: "updatedAt",
    compare: "previous-period",
    icon: kitIcon("FileText"),
    link: "list",
  }),
  newPages: metric({
    label: "New pages",
    collection: "pages",
    date: "createdAt",
    compare: "previous-period",
    spark: true,
    icon: kitIcon("Files"),
  }),
  inReview: metric({
    label: "In review",
    collection: "pages",
    where: { _status: { equals: "draft" } },
    icon: kitIcon("Clock"),
    link: { preset: "Pages in review" },
  }),
  articles: metric({
    label: "Articles",
    collection: "articles",
    date: "createdAt",
    compare: "previous-period",
    icon: kitIcon("Newspaper"),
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
    span: 2,
  }),
} satisfies NonNullable<AdminKitOptions["dashboard"]>["widgets"];

const options: AdminKitOptions = {
  queues: {
    review: {
      collection: "pages",
      preset: "Pages in review",
      label: "In review",
      icon: kitIcon("Clock"),
    },
  },
  views: {
    team: {
      path: "/team-overview",
      Component: "/components/admin/TeamOverviewView#TeamOverviewView",
      label: "Team overview",
      icon: kitIcon("Users"),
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
            icon: kitIcon("Files"),
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true, icon: kitIcon("FileText") },
              { collection: "articles", icon: kitIcon("Newspaper") },
              { collection: "playground", label: "Sandbox", icon: kitIcon("FlaskConical") },
              { collection: "blocks-lab", icon: kitIcon("FlaskConical") },
            ],
          },
          {
            label: "Library",
            icon: kitIcon("BookOpen"),
            entries: [
              { collection: "media", icon: kitIcon("Image") },
              { collection: "presets", icon: kitIcon("Blocks") },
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
            icon: kitIcon("Users"),
            entries: [{ view: "team" }],
          },
          {
            label: "System",
            icon: kitIcon("Settings"),
            collapsible: false,
            entries: [
              { collection: "workflow-instances", icon: kitIcon("Workflow") },
              { collection: "audit-events", icon: kitIcon("Shield") },
              { collection: "payload-mcp-api-keys", icon: kitIcon("KeyRound") },
            ],
          },
        ],
      },
    ],
  },
  branding: {
    titleSuffix: "– Dev",
    favicon: "/admin-kit/favicon.svg",
    logo: { src: "/admin-kit/logo.svg", srcDark: "/admin-kit/logo-dark.svg", alt: "Dev Site" },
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
        icon: kitIcon("User"),
        roles: ["admin"],
      },
      {
        global: "header",
        label: "Site header",
        description: "Navigation links shown on every page",
        icon: kitIcon("Menu"),
        roles: ["admin", "editor"],
      },
      {
        global: "footer",
        label: "Site footer",
        description: "Links and legal line under every page",
        icon: kitIcon("Menu"),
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
        { widget: "band" },
        { widget: "pagesOverTime" },
        { widget: "review" },
        { widget: "pageStatus" },
        { widget: "team" },
        { widget: "busiest" },
        { widget: "health" },
        { widget: "activity" },
        { widget: "people" },
        { payloadWidget: "workflows-plugin" },
      ],
      editor: [
        { widget: "band" },
        { widget: "review" },
        { widget: "drafts" },
        { widget: "health" },
        { widget: "create" },
        { widget: "latestImage" },
        { widget: "upcoming" },
        { widget: "untouched" },
        { payloadWidget: "workflows-plugin" },
      ],
      default: [
        { widget: "band" },
        { widget: "create", span: 2 },
        { widget: "activity" },
        { payloadWidget: "workflows-plugin" },
      ],
    },
  },
};

// ADMIN_KIT_STOCK=1 compares against stock Payload; the views stay, because the policy has a gate for each.
export const adminKitOptions: AdminKitOptions = process.env.ADMIN_KIT_STOCK
  ? { views: options.views }
  : options;
