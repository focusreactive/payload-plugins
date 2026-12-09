import axios from "axios";
import { got } from "got";
import * as http from "node:http";
import { request } from "node:https";

declare const target: string;
declare const other: { get: (url: string) => string };
const API = "https://api.example.com/v1";

export const axiosCaught = () => axios.get(target);
export const axiosCreateCaught = () => axios.create({ baseURL: target });
export const gotCaught = () => got(target);
export const httpsCaught = () => request(target);
export const namespaceCaught = () => http.get(target);
export const requireCaught = () => {
  // oxlint-disable-next-line global-require
  const client = require("axios");
  return client.get(target);
};
export const dynamicImportCaught = async () => {
  const { default: client } = await import("axios");
  return client.get(target);
};
export const xhrCaught = () => new XMLHttpRequest();
export const socketCaught = () => new WebSocket(target);
export const fetchAliasCaught = () => {
  const send = fetch;
  return send(target);
};
export const fetchBracketCaught = () => globalThis["fetch"](target);

export const axiosConstant = () => axios.get("https://api.example.com/v1/items");
export const axiosCreateConstant = () => axios.create({ baseURL: API, timeout: 5000 });
export const gotFixedOrigin = () => got(`${API}/items/${target}`);
export const fetchFixedOrigin = () => fetch(`https://api.example.com/items/${target}`);
export const fetchSameOriginPath = () => fetch(`/api/items/${target}`);
export const socketConstant = () => new WebSocket("wss://example.com/live");
export const otherClient = () => other.get(target);

export const fetchHostFromInput = () => fetch(`https://${target}/items`);
export const fetchProtocolRelative = () => fetch(`/${target}`);

// security-allow server-fetch: the host comes from the plugin's own config, never from a request
export const axiosAllowed = () => axios.get(target);
