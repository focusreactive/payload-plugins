import { createContext } from "react";

import type { OverlayScope } from "../overlayScope";

export const OverlayScopeContext = createContext<OverlayScope | null>(null);
