import { randomUUID } from "node:crypto";

import { Client } from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SERVER_URL = process.env.TEST_POSTGRES_SERVER_URL ?? "postgres://127.0.0.1:5432/postgres";

const onServer = async (statement: string) => {
  const client = new Client({ connectionString: SERVER_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
};

// Dropped here, after the test workers exit: the content agent never closes its own memory pool.
export default async function setup(project: TestProject) {
  const url = new URL(SERVER_URL);
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run against a non-local Postgres server: ${url.hostname}`);
  }
  const database = `content_agent_demo_test_${randomUUID().replaceAll("-", "")}`;
  url.pathname = `/${database}`;
  process.stdout.write(`content-agent-demo integration test database: ${url}\n`);
  await onServer(`CREATE DATABASE "${database}"`);
  project.provide("databaseUrl", url.toString());
  return () => onServer(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
}
