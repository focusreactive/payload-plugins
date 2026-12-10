import React from "react";

import { getLoginProviders } from "@/lib/auth/oidc/loginProviders";

import { SSOButtonsClient } from "./SSOButtonsClient";

export default function SSOButtons() {
  const providers = getLoginProviders();
  if (providers.length === 0) return null;
  return <SSOButtonsClient providers={providers} />;
}
