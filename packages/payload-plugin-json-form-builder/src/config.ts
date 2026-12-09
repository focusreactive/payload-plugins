import type { FieldHook, PayloadRequest } from "payload";
import type { Holds } from "./field/htmlToLexical.js";
import type { TypedNode } from "./field/typedJson.js";

// No React and no `@payloadcms/ui` here: a Payload config is loaded by a plain Node process that
// cannot read the stylesheets those packages pull in.
export type JsonFormClientConfig = {
  anchor: string;
  holds: Holds;
  uploads: false | string;
  library: null | { global: string; field: string };
  shapes: Record<string, TypedNode[]>;
};

export type JsonFormServer = {
  mayBuild: (req: PayloadRequest) => Promise<boolean>;
  beforeValidate: FieldHook;
  beforeChange: FieldHook;
  afterRead: FieldHook;
};

export const CONFIG_KEY = "jsonFormBuilder";
