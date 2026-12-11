import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";
import { clientComponentPath } from "../../shared/utils/componentPath.js";

import type { CacheProviderSource } from "./CacheProvider.server.js";

export class CacheProviderExport implements RawPayloadComponentExport {
  path = clientComponentPath("app/cache/CacheProvider.server");
  serverProps: CacheProviderSource;

  constructor(source: CacheProviderSource) {
    this.serverProps = source;
  }
}
