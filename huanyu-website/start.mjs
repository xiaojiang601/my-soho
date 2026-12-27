import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const envFile=fileURLToPath(new URL('./.env',import.meta.url))
if(existsSync(envFile))process.loadEnvFile(envFile)
process.env.NITRO_PORT ||= '13008'
process.env.NITRO_HOST ||= '127.0.0.1'
await import('./.output/server/index.mjs')
