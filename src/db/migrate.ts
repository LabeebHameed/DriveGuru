import nextEnv from "@next/env";
import { migrateDb } from "./client";

nextEnv.loadEnvConfig(process.cwd());
const { target } = await migrateDb();
console.log(`migrations applied (${target})`);
process.exit(0);
