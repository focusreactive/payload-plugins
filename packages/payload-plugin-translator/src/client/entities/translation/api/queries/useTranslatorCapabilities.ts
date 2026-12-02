import { useQuery } from "@tanstack/react-query";
import { ofetch } from "ofetch";

import { useTranslateKitConfig } from "../../../../app/config/index.js";

export type TranslatorCapabilities = {
  translate: boolean;
  translateInBulk: boolean;
  publish: boolean;
  manageJobs: boolean;
};

const NONE: TranslatorCapabilities = {
  translate: false,
  translateInBulk: false,
  publish: false,
  manageJobs: false,
};

/** What the signed-in user may do with the translator; the server checks each again on use. */
export function useTranslatorCapabilities(): TranslatorCapabilities {
  const { basePath } = useTranslateKitConfig();
  const { data } = useQuery({
    queryKey: ["translator-capabilities"],
    queryFn: ({ signal }) =>
      ofetch<TranslatorCapabilities>(`/api${basePath}/capabilities`, { method: "get", signal }),
    staleTime: 60_000,
    retry: false,
  });
  return data ?? NONE;
}
