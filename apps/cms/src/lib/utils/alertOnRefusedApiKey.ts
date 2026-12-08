import type { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";

type RefusalListener = NonNullable<
  NonNullable<Parameters<typeof withAccessPolicy>[2]>["onRefusal"]
>;

export const REFUSED_API_KEY_ALERT = "api-key-refused";

// The guard already logs every refusal as a warning; an API key that is refused is a leaked or misused key, so it is logged as an error to alert on.
export const alertOnRefusedApiKey: RefusalListener = (event) => {
  if (event.channel === "api-key") {
    console.error(JSON.stringify({ alert: REFUSED_API_KEY_ALERT, ...event }));
  }
};
