import type { Payload } from "payload";
import type { Pool } from "pg";

export const vectorPool = (payload: Payload): Pool =>
  // security-allow payload-db: parameterised pgvector and full-text queries on document_embeddings and the posts/page content tables, which the Local API cannot express; site() re-reads every returned id under the access policy
  payload.db.pool as unknown as Pool;
