import { env, requireStand } from "../../stand.mjs";

const { Client } = requireStand("pg");
const client = new Client({ connectionString: env.DATABASE_URL });
await client.connect();
const result = await client.query(process.argv[2]);
console.log(JSON.stringify(result.rows ?? result.rowCount));
await client.end();
