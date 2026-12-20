import {seedWrapped} from "./seed-wrapped"
import nextEnv from "@next/env"
nextEnv.loadEnvConfig(process.cwd())
seedWrapped().then(()=>{ console.log("Asha Menon graduated"); process.exit(0) })
.catch(error=>{ console.error(error); process.exit(1) })
