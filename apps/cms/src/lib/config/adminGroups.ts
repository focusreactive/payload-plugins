// Sidebar groups, in the order the admin nav shows them (`orderNavGroups`). Payload groups nav
// entries by the resolved label, so every member must use the same object to land in one group.
export const ADMIN_GROUPS = {
  content: { en: "Content", es: "Contenido" },
  blog: { en: "Blog", es: "Blog" },
  visualSections: { en: "Visual sections", es: "Secciones visuales" },
  editorial: { en: "Editorial", es: "Editorial" },
  site: { en: "Site", es: "Sitio" },
  teamAndAccess: { en: "Team & access", es: "Equipo y acceso" },
  system: { en: "System", es: "Sistema" },
} as const satisfies Record<string, Record<"en" | "es", string>>;
