import { describe, expect, it } from 'vitest'
import { validateToolchain } from '../../lib/config/toolchain.ts'

describe('installation toolchain checks', () => {
  it('accepts the pinned package manager and supported Node release', () => {
    expect(() => validateToolchain('24.17.0', 'pnpm/12.5.1 npm/? node/v24.17.0 win32 x64')).not.toThrow()
  })

  it.each(['18.20.0', '22.20.0', '24.16.0', '25.0.0', 'invalid'])('rejects unsupported Node %s', (version) => {
    expect(() => validateToolchain(version, 'pnpm/12.5.1')).toThrow('Node.js')
  })

  it.each([undefined, 'npm/11.0.0', 'pnpm/12.3.4', 'pnpm/12.5.10', 'pnpm/13.0.0'])('rejects an unverified package-manager invocation: %s', (agent) => {
    expect(() => validateToolchain('24.17.0', agent)).toThrow('pnpm 12.5.1')
  })
})
