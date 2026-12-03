import type { AccessGuard } from "./types.js";

/**
 * Lets every signed-in user through. A request with no session is refused with 401 before any guard runs.
 *
 * Pass this to say so on purpose. The translation endpoints write to the host's documents and spend
 * money at the translation provider, so the plugin refuses to start without a decision either way —
 * and "open" has to be written down rather than inherited by omission.
 *
 * @since 0.14.0
 */
export class AnyAccessGuard implements AccessGuard {
  async check(): Promise<boolean> {
    return true;
  }
}
