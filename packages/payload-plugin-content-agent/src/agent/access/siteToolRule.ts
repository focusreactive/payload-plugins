import type { PayloadRequest } from "payload";
import type { McpToolAccess } from "../../types.js";
import type { ToolRule } from "./guardTools.js";

/** The rule of the option `mcpToolAccess`. Without the option every person may call each tool. */
export const siteToolRule =
  (mcpToolAccess: McpToolAccess | undefined, req: PayloadRequest | undefined): ToolRule =>
  async (toolName) => {
    if (!mcpToolAccess) return true;
    if (!req) return false;

    try {
      return (await mcpToolAccess({ req, toolName })) === true;
    } catch (err) {
      console.error(
        `[Content Agent] mcpToolAccess() threw for "${toolName}" - the tool is not offered:`,
        err
      );

      return false;
    }
  };
