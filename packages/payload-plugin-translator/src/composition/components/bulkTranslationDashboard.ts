import { clientComponentPath } from "../../client/shared/utils/componentPath.js";
import { BUILT_IN_MODULE_NAMES } from "../../server/modules/plugin-config/builtInNames.js";
import type { TranslationComponent } from "../../server/modules/plugin-config/index.js";
import { TRANSLATE_IN_BULK } from "../../server/modules/plugin-config/rights.js";

/**
 * The bulk dashboard on the list view. Calls the routes of `documentTranslation`, so list that module
 * too.
 *
 * @since 2.0.0
 */
export function bulkTranslationDashboard(): TranslationComponent {
  return {
    needs: [BUILT_IN_MODULE_NAMES.documentTranslation],
    attach(ctx) {
      ctx.addSlot({
        slot: "beforeListTable",
        component: {
          path: clientComponentPath(
            "widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server"
          ),
        },
        right: TRANSLATE_IN_BULK,
      });
    },
  };
}
