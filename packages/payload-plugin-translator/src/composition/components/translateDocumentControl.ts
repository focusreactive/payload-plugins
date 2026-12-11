import { clientComponentPath } from "../../client/shared/utils/componentPath.js";
import { BUILT_IN_MODULE_NAMES } from "../../server/modules/plugin-config/builtInNames.js";
import type { TranslationComponent } from "../../server/modules/plugin-config/index.js";
import { TRANSLATE } from "../../server/modules/plugin-config/rights.js";

/**
 * The per-document control on every managed collection's edit view, and on every managed global's.
 * Calls the routes of `documentTranslation`, so list that module too.
 *
 * @since 2.0.0
 */
export function translateDocumentControl(): TranslationComponent {
  return {
    needs: [BUILT_IN_MODULE_NAMES.documentTranslation],
    attach(ctx) {
      ctx.addSlot({
        slot: "beforeDocumentControls",
        component: {
          path: clientComponentPath("widgets/translate-document/ui/TranslateDocument.server"),
        },
        right: TRANSLATE,
        props: ({ kind, slug }) =>
          kind === "global" ? { globalSlug: slug } : { collectionSlug: slug },
        onGlobals: true,
      });
    },
  };
}
