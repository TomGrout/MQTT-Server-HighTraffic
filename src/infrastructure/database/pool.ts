import { Pool } from "pg"
import "dotenv/config";

export const dbPool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "postgres",
  user: "postgres",
  password: process.env.DB_PASS || "postgres",


  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 20000,
  max: 80,
  min: 2,
  // onConnect: async (client) => {console.log("New connection in dbPool")},
  pipeline: true,
})

dbPool.on("error", (err, client) => {
  console.error("Error on idle Postgres client - ", err);
  process.exit(-1);
})