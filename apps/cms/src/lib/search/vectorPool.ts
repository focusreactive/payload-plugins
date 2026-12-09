import type { Payload } from "payload";
import type { Pool } from "pg";

export const vectorPool = (payload: Payload): Pool =>
  // security-allow payload-db: parameterised pgvector queries on document_embeddings, which the Local API cannot express
  payload.db.pool as unknown as Pool;
