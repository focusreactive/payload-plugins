/**
 * Data that can cross from the server to the browser. A value typed by an `interface` has no index
 * signature and is not assignable: use a `type` alias. Pass data, and let the target call a route.
 *
 * @since 1.0.0
 */
export type SerializableValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly SerializableValue[]
  | { readonly [key: string]: SerializableValue };
