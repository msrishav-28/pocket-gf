export function validateToolchain(nodeVersion: string, userAgent: string | undefined): void {
  const [major, minor] = nodeVersion.split('.').map(Number)
  if (major !== 24 || !Number.isFinite(minor) || minor < 17) {
    throw new Error('Use Node.js 24.17.0 or a later Node.js 24 patch/minor release; see .node-version.')
  }
  const manager = userAgent?.match(/^pnpm\/(\d+\.\d+\.\d+)(?:\s|$)/)?.[1]
  if (manager !== '12.5.1') {
    throw new Error('Run this project with pnpm 12.5.1. Other package managers and versions are not supported.')
  }
}
