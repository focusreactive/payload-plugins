"use client";

import { useId, useState } from "react";

import {
  type DocumentAddress,
  describePanelStatus,
  documentPanelStatus,
  PanelStatusMarker,
  useDocumentTranslationState,
} from "../../../entities/translation/index.js";
import SideDrawer from "../../../shared/ui/SideDrawer/index.js";
import { TranslateButton } from "../../../shared/ui/TranslateButton/index.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { TranslationsPanel } from "./TranslationsPanel.js";
import { useRefetchOnSave } from "./useRefetchOnSave.js";

type TranslateDocumentProps = {
  document: DocumentAddress;
  /** The host's locales, source and targets alike. */
  locales: readonly LocaleChoice[];
};

const TranslateDocument = ({ document, locales }: TranslateDocumentProps) => {
  const read = useDocumentTranslationState(document);
  useRefetchOnSave(read.refetch);

  const [open, setOpen] = useState(false);
  const headingId = useId();

  const source = read.data?.sourceLocale ?? locales[0]?.code ?? "";
  const status = read.data ? documentPanelStatus(read.data.locales) : undefined;
  const { tone, title } = describePanelStatus(status, "Translate this document");

  return (
    <>
      <TranslateButton
        size="md"
        iconOnly
        reason={null}
        $variant="outlined-light"
        aria-label={`Open translations — ${title}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={title}
        adornment={<PanelStatusMarker tone={tone} />}
        onClick={() => setOpen(true)}
      />
      <SideDrawer open={open} onClose={() => setOpen(false)} labelledBy={headingId}>
        <TranslationsPanel
          headingId={headingId}
          document={document}
          read={read}
          locales={locales}
          source={source}
          onClose={() => setOpen(false)}
        />
      </SideDrawer>
    </>
  );
};

export default TranslateDocument;
