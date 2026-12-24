import { toWords } from "payload/shared";

export const SECTION_LABELS = {
  cardsGrid: { en: "Cards", es: "Tarjetas" },
  carousel: { en: "Image carousel", es: "Carrusel de imágenes" },
  chart: { en: "Chart", es: "Gráfico" },
  content: { en: "Text and image", es: "Texto e imagen" },
  ctaBand: { en: "Call to action", es: "Llamada a la acción" },
  faq: { en: "FAQ", es: "Preguntas frecuentes" },
  globalSectionSlot: { en: "Reusable section", es: "Sección reutilizable" },
  logos: { en: "Logos", es: "Logos" },
  newsletter: { en: "Newsletter signup", es: "Suscripción al boletín" },
  rawHtml: { en: "Custom HTML", es: "HTML personalizado" },
  stats: { en: "Key numbers", es: "Cifras clave" },
  testimonialsList: { en: "Testimonials", es: "Testimonios" },
} as const;

const DEFAULT_LOCALE = "en";

const isSection = (blockType: string): blockType is keyof typeof SECTION_LABELS =>
  blockType in SECTION_LABELS;

export function sectionLabelOf(blockType: string, locale: string = DEFAULT_LOCALE): string {
  if (!isSection(blockType)) {
    return toWords(blockType);
  }
  const label: Record<string, string> = SECTION_LABELS[blockType];
  return label[locale] ?? label[DEFAULT_LOCALE] ?? toWords(blockType);
}
