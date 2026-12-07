import { useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { DocumentAddress } from "../../../entities/translation/index.js";
import { useLocaleCommands } from "./useLocaleCommands.js";

export function useLocaleActions(document: DocumentAddress, locale: LocaleCode) {
  const commands = useLocaleCommands(document, locale);
  const [askingRebuild, setAskingRebuild] = useState(false);
  return {
    commands,
    askingRebuild,
    askRebuild: () => setAskingRebuild(true),
    settleRebuild: () => setAskingRebuild(false),
  };
}
