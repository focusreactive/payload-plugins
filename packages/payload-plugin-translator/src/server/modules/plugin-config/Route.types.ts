import type { Endpoint } from "payload";

export type Route = Pick<Endpoint, "method" | "path">;
