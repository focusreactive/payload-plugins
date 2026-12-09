import { type CollectionSlug, handleEndpoints, type Payload } from "payload";

type Role = "admin" | "editor";

export interface ToolAnswer {
  content: { text: string }[];
  isError?: boolean;
}

export const createMcpClient = (payload: Payload) => {
  let rpcId = 0;

  const createKey = async (name: string, roles: Role[], tools: Record<string, boolean>) => {
    const user = await payload.create({
      collection: "users",
      data: { email: `${name}@mcp.local`, password: "mcp-password-1", roles },
      overrideAccess: true,
    });
    const apiKey = `key-${name}-${"x".repeat(24)}`;
    await payload.create({
      collection: "payload-mcp-api-keys" as CollectionSlug,
      data: {
        user: user.id,
        label: name,
        enableAPIKey: true,
        apiKey,
        "payload-mcp-tool": tools,
      } as never,
      overrideAccess: true,
    });
    return apiKey;
  };

  const rpc = async (key: string, method: string, params: Record<string, unknown> = {}) => {
    rpcId += 1;
    const response = await handleEndpoints({
      config: payload.config,
      request: new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params }),
      }),
    });
    const text = await response.text();
    const data = text.includes("data: ")
      ? text
          .split("\n")
          .filter((line) => line.startsWith("data: "))
          .map((line) => line.slice(6))
          .at(-1)
      : text;
    return JSON.parse(data ?? "null");
  };

  const call = async (key: string, name: string, args: Record<string, unknown>) => {
    const { result } = await rpc(key, "tools/call", { name, arguments: args });
    return result as ToolAnswer;
  };

  const toolNames = async (key: string) => {
    const { result } = await rpc(key, "tools/list");
    return ((result?.tools ?? []) as { name: string }[]).map((tool) => tool.name);
  };

  const instructions = async (key: string) => {
    const { result } = await rpc(key, "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "int-test", version: "1" },
    });
    return result.instructions as string;
  };

  return { createKey, rpc, call, toolNames, instructions };
};
