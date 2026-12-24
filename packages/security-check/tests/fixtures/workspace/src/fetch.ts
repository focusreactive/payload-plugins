declare const host: string;
const HEALTH_URL = "https://status.example.com/health";

export const caught = () => fetch(`https://${host}/data`);
export const caughtOnGlobal = () => globalThis.fetch(host);
export const passesLiteral = () => fetch("https://api.example.com/v1/items");
export const passesConstant = () => fetch(HEALTH_URL);

// security-allow server-fetch: the host comes from the plugin's own config, never from a request
export const allowed = () => fetch(host);

// security-allow server-fetch: nope
export const rejected = () => fetch(host);
