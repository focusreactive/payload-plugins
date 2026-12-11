import { TranslatorConfigError } from "../../../core/errors/index.js";

const SEGMENT = /^(?:[a-z0-9_-]+|:[A-Za-z_]\w*)$/u;

export function refuseABadRoutePath(moduleName: string, path: string): void {
  const segments = path.split("/");
  const wellFormed =
    segments[0] === "" &&
    segments.length > 1 &&
    segments.slice(1).every((segment) => SEGMENT.test(segment));
  if (wellFormed) return;
  throw new TranslatorConfigError(
    `payload-plugin-translator: module "${moduleName}" adds a route with the path "${path}", which ` +
      "the plugin does not accept. A path is `/` and lowercase segments (`a-z`, `0-9`, `_`, `-`) " +
      "or `:name` parameters, with no trailing slash, no uppercase, no modifier, no `//` and no `..`."
  );
}
