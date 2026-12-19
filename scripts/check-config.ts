import nextEnv from '@next/env'
import { ConfigurationError, readServerEnvironment } from '../lib/config/environment.ts'

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production')

try {
  readServerEnvironment(process.env)
  console.log('Server configuration is valid. Database connectivity and owner setup are separate checks.')
} catch (error) {
  console.error(error instanceof ConfigurationError ? error.message : 'Server configuration check failed.')
  process.exitCode = 1
}
