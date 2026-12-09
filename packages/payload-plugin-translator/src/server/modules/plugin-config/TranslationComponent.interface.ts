import type { ComponentContext } from "./ComponentContext.interface.js";

/**
 * An admin control the plugin attaches to every managed collection.
 *
 * @since 1.0.0
 */
export interface TranslationComponent {
  /**
   * The names of the modules whose routes the component's targets call. Checked after every module
   * and component ran: a name that is not a listed module stops the config at boot.
   */
  readonly needs?: readonly string[];
  /**
   * Called once at boot to add the component's slots and columns.
   *
   * @param ctx - What the component may contribute through.
   */
  attach(ctx: ComponentContext): void;
}
