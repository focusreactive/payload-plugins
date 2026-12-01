import type { Block, Field } from "payload";

import { DEFAULT_VALUES } from "@/lib/constants/defaultValues";
import { getBlockPreviewImage } from "@/lib/utils/blockPreviewImage";
import {
  createLocalizedDefault,
  createLocalizedRichText,
  createRichTextState,
} from "@/lib/utils/createLocalizedDefault";
import { generateRichText } from "@/lib/utils/generateRichText";
import type { Locale } from "@/lib/types";
import { injectSection } from "@/lib/fields/section/injectSection";
import { sectionHeadingField } from "@/lib/fields/sectionHeadingField";
import { SECTION_LABELS } from "@/blocks/sectionLabels";

function buildFaqItems(locale: Locale) {
  const { question, answer } = DEFAULT_VALUES.blocks.faq;
  return Array.from({ length: 3 }, () => ({
    answer: createRichTextState(answer[locale].heading, answer[locale].paragraph),
    question: question[locale],
  }));
}

const fields: Field[] = [
  sectionHeadingField({ title: DEFAULT_VALUES.blocks.faq.heading }),
  {
    admin: { initCollapsed: true },
    defaultValue: createLocalizedDefault({
      en: buildFaqItems("en"),
      es: buildFaqItems("es"),
    }),
    fields: [
      {
        label: { en: "Question", es: "Pregunta" },
        localized: true,
        name: "question",
        required: true,
        type: "text",
      },
      {
        defaultValue: createLocalizedRichText(DEFAULT_VALUES.blocks.faq.answer),
        editor: generateRichText(),
        label: { en: "Answer", es: "Respuesta" },
        localized: true,
        name: "answer",
        required: true,
        type: "richText",
      },
    ],
    label: { en: "Questions", es: "Preguntas" },
    labels: {
      plural: { en: "Questions", es: "Preguntas" },
      singular: { en: "Question", es: "Pregunta" },
    },
    localized: true,
    minRows: 1,
    name: "items",
    required: true,
    type: "array",
  },
];

export const FaqBlock: Block = injectSection({
  slug: "faq",
  interfaceName: "FaqBlock",
  ...getBlockPreviewImage("FAQ Section"),
  labels: {
    plural: { en: "FAQ", es: "Preguntas frecuentes" },
    singular: SECTION_LABELS.faq,
  },
  fields,
});
