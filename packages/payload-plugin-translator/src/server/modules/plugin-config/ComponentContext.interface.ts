import type { RightReference } from "./ModuleRoute.types.js";
import type { SerializableValue } from "./SerializableValue.types.js";

/**
 * Where a component's code lives, in the form Payload's import map resolves.
 */
export type ComponentTarget = {
  /**
   * A path Payload's import map can resolve.
   */
  readonly path: string;
  /**
   * The export to render; the default export when omitted.
   */
  readonly exportName?: string;
};

/**
 * The props a slot hands its target; for a server target they override Payload's own.
 */
export type ComponentProps = { readonly [key: string]: SerializableValue };

/**
 * The admin slots a component may fill: the edit view's document controls, and above the list
 * table.
 */
export type ComponentSlotName = "beforeDocumentControls" | "beforeListTable";

/**
 * A target placed in one admin slot of every managed collection.
 */
export type ComponentSlot = {
  /**
   * The admin slot the target fills.
   */
  readonly slot: ComponentSlotName;
  /**
   * The component rendered in the slot.
   */
  readonly component: ComponentTarget;
  /**
   * Enforced by the plugin: the target is rendered only for a user who holds this right.
   */
  readonly right: RightReference;
  /**
   * Called once per managed collection at boot, not per render.
   */
  readonly props?: (collection: { readonly slug: string }) => ComponentProps;
};

/**
 * A `ui` column on every managed collection's list, rendered by a cell component.
 */
export type ComponentColumn = {
  /**
   * The field name the column is added under; it must not be a name the collection already has.
   */
  readonly name: string;
  /**
   * The column header.
   */
  readonly label?: string;
  /**
   * The component that renders each row's cell; a client cell receives `cellData` and `rowData`.
   */
  readonly cell: ComponentTarget;
  /**
   * Enforced by the plugin: the cell is rendered only for a user who holds this right.
   */
  readonly right: RightReference;
};

/**
 * What an admin component may contribute: a guarded slot or a guarded `ui` column on each managed
 * collection, nothing on the server. The right of `addSlot` and `addColumn` is mandatory and is
 * enforced by the plugin: a target never has to ask.
 *
 * @internal
 */
export interface ComponentContext {
  /**
   * The plugin settings a component may read, such as the `basePath` its target's routes sit under.
   */
  readonly settings: { readonly basePath: string };
  /**
   * Places a guarded target in one admin slot of every managed collection; the same target, right
   * and props in one slot are placed once.
   *
   * @param slot - Where the target goes, the right it requires, and its props.
   * @throws {TranslatorConfigError} When `slot.right` is not a right of "translator" or of a listed
   * module.
   */
  addSlot(slot: ComponentSlot): void;
  /**
   * Adds a guarded `ui` column to every managed collection's list; a collection that already has a
   * field of that name stops the config at boot with `CollectionFieldClashError`.
   *
   * @param column - The column and the right its cells require.
   * @throws {TranslatorConfigError} When `column.right` is not a right of "translator" or of a
   * listed module.
   */
  addColumn(column: ComponentColumn): void;
}
