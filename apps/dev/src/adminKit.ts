import type { AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";

import { roleOf } from "./collections/Users";

const icon = (name: string) => `/components/admin/icons#${name}`;

const everyKitWidget = [
  { widgetSlug: "admin-kit-work-queue", width: "medium", data: { queue: "review" } },
  { widgetSlug: "workflows-plugin", width: "full" },
  { widgetSlug: "admin-kit-scheduled", width: "medium" },
  { widgetSlug: "admin-kit-stale", width: "medium" },
  { widgetSlug: "admin-kit-recent", width: "medium" },
  { widgetSlug: "admin-kit-quick-create", width: "medium" },
] as const;

const options: AdminKitOptions = {
  roles: (user) => {
    const role = roleOf(user);
    return role ? [role] : [];
  },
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
      roles: ["admin"],
      icon: icon("TeamIcon"),
    },
  },
  sidebar: {
    sections: [
      {
        title: "Content",
        groups: [
          {
            label: "Pages",
            icon: icon("ContentIcon"),
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true },
              { collection: "articles" },
              { collection: "playground", label: "Sandbox" },
            ],
          },
          {
            label: "Library",
            icon: icon("LibraryIcon"),
            entries: [{ collection: "media" }, { collection: "presets" }],
          },
          {
            label: "Site",
            icon: icon("SiteIcon"),
            entries: [{ global: "header", label: "Site header" }],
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
            entries: [{ collection: "users" }, { view: "team" }],
          },
          {
            label: "System",
            icon: icon("SystemIcon"),
            entries: [
              { collection: "workflow-instances" },
              { collection: "audit-events" },
              { collection: "payload-mcp-api-keys" },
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
    accent: process.env.ADMIN_KIT_ACCENT ?? { light: "#1a56db", dark: "#76a9fa" },
  },
  dashboard: {
    widgets: [
      {
        slug: "pages-per-day",
        Component: "/components/admin/PagesPerDayWidget#PagesPerDayWidget",
        label: "Pages per day",
        minWidth: "medium",
      },
    ],
    stale: { collections: ["pages", "articles"], days: 30 },
    layouts: {
      admin: [...everyKitWidget, { widgetSlug: "pages-per-day", width: "full" }],
      editor: [...everyKitWidget],
      default: [
        { widgetSlug: "admin-kit-quick-create", width: "medium" },
        { widgetSlug: "admin-kit-recent", width: "medium" },
        { widgetSlug: "workflows-plugin", width: "full" },
      ],
    },
  },
};

// ADMIN_KIT_STOCK=1 installs the kit with no options, to compare against stock Payload.
export const adminKitOptions: AdminKitOptions = process.env.ADMIN_KIT_STOCK ? {} : options;
