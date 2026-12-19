import { validateToolchain } from '../lib/config/toolchain.ts'

try {
  validateToolchain(process.versions.node, process.env.npm_config_user_agent)
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Toolchain validation failed.')
  process.exitCode = 1
}
