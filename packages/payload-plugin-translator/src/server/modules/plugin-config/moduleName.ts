import { TranslatorConfigError } from "../../../core/errors/index.js";

import { RESERVED_MODULE_NAMES, TRANSLATOR_NAMESPACE } from "./builtInNames.js";

const NAME = /^[a-z0-9][a-z0-9_-]*$/u;

const refuse = (name: string, rule: string): never => {
  throw new TranslatorConfigError(
    `payload-plugin-translator: the module name "${name}" is refused: ${rule}`
  );
};

export function refuseABadModuleName(name: string): void {
  if (name === TRANSLATOR_NAMESPACE || name.startsWith(`${TRANSLATOR_NAMESPACE}:`)) {
    refuse(
      name,
      "`translator` and every name starting with `translator:` belong to the plugin; a built-in module that was copied is refused too."
    );
  }
  if (RESERVED_MODULE_NAMES.includes(name)) {
    refuse(name, "it is the first segment of a built-in route, or held back for one.");
  }
  if (!NAME.test(name)) {
    refuse(
      name,
      "a name is one lowercase path segment: `a-z`, `0-9`, `_` and `-`, starting with a letter or a digit."
    );
  }
}
