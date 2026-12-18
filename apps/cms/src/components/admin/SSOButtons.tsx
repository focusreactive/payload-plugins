import React from "react";

import { getLoginProviders } from "@/lib/auth/oidc/loginProviders";

import { SSOButtonsClient } from "./SSOButtonsClient";

export default function SSOButtons() {
  return <SSOButtonsClient providers={getLoginProviders()} />;
}
