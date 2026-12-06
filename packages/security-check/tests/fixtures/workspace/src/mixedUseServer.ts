"use server";

import { action as guarded } from "@focus-reactive/payload-plugin-guard";

const action = (definition: unknown) => async () => definition;

export const publish = guarded({} as never);
export const lookalike = action({});
