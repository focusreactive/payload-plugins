"use client";

import { useId, useState } from "react";

import {
  type DocumentAddress,
  describePanelStatus,
  documentPanelStatus,
  PanelStatusMarker,
  useDocumentTranslationState,
  type LocaleChoice,
} from "../../../entities/translation/index";
import { Hint } from "../../../shared/ui/Hint/index";
import SideDrawer from "../../../shared/ui/SideDrawer/index";
import { TranslateButton } from "../../../shared/ui/TranslateButton/index";
import { TranslationsPanel } from "./TranslationsPanel";
import { useRefetchOnSave } from "./useRefetchOnSave";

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
  const { tone, title } = describePanelStatus(
    read.data ? documentPanelStatus(read.data.locales) : { kind: "none" },
    "Translate this document"
  );

  return (
    <>
      <Hint text={title}>
        <TranslateButton
          size="md"
          iconOnly
          reason={null}
          $variant="outlined-light"
          aria-label={`Open translations — ${title}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          adornment={<PanelStatusMarker tone={tone} />}
          onClick={() => setOpen(true)}
        />
      </Hint>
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
