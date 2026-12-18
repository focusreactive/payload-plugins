import type { PayloadRequest } from "payload";

export type RightReference = {
  readonly module: string;
  readonly right: string;
};

export type ModuleRouteMethod = "get" | "post" | "put" | "patch" | "delete";

export type ModuleRoute = {
  readonly method: ModuleRouteMethod;
  readonly path: `/${string}`;
  readonly right: RightReference;
  handler(req: PayloadRequest): Promise<Response>;
};
