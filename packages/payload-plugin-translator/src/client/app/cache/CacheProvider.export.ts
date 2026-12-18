import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport";
import { clientComponentPath } from "../../shared/utils/componentPath";

import type { CacheProviderSource } from "./CacheProvider.server";

export class CacheProviderExport implements RawPayloadComponentExport {
  path = clientComponentPath("app/cache/CacheProvider.server");
  serverProps: CacheProviderSource;

  constructor(source: CacheProviderSource) {
    this.serverProps = source;
  }
}
