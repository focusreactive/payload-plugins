/**
 * Type-checked by `check-types` only: never imported, never run.
 */

import type { ComponentContext } from "../ComponentContext.interface.js";
import type { TranslationComponent } from "../TranslationComponent.interface.js";

declare const ctx: ComponentContext;

const right = { module: "translator", right: "translate" } as const;
const component = { path: "/components/Export" };

class WithMethods {
  value = 1;
  describe(): string {
    return "x";
  }
}

type Limit = { limit: number; mode: "a" | "b" };
interface Shaped {
  limit: number;
}
declare const shaped: Shaped;
declare const typed: Limit;

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error a function does not cross to the browser
  props: () => ({ onExport: () => 1 }),
});

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error a Date does not cross to the browser
  props: () => ({ when: new Date() }),
});

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error a Map does not cross to the browser
  props: () => ({ m: new Map<string, string>() }),
});

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error a symbol does not cross to the browser
  props: () => ({ s: Symbol("x") }),
});

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error an instance of a class with methods does not cross to the browser
  props: () => ({ b: new WithMethods() }),
});

ctx.addSlot({
  slot: "beforeListTable",
  component,
  right,
  // @ts-expect-error a value typed by an interface has no index signature: use a type alias
  props: () => ({ shaped }),
});

// @ts-expect-error `right` is mandatory: there is no open slot
ctx.addSlot({ slot: "beforeListTable", component });

export const classForm: TranslationComponent = {
  attach(context) {
    context.addSlot({
      slot: "beforeListTable",
      component,
      right,
      // @ts-expect-error the `ctx` a component's `attach` receives refuses a class instance too
      props: () => ({ b: new WithMethods() }),
    });
  },
};

export const dataCompiles = () =>
  ctx.addSlot({
    slot: "beforeListTable",
    component,
    right,
    props: ({ slug }) => ({
      slug,
      typed,
      limit: Number.NaN,
      nothing: undefined,
      list: [1, "a", null],
    }),
  });
