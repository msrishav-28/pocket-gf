import * as fs from 'node:fs/promises'
import { expect, test, type Cookie, type Page } from '@playwright/test'
import { E2E_STATE_FILE } from './global-setup.ts'

const REQUIRED_FONT_FAMILIES = ['Sansita', 'Nunito Sans', 'Lora'] as const

const VIEWPORTS = [
  { name: 'desktop', width: 1524, height: 727 },
  { name: 'mobile', width: 390, height: 844 },
] as const

interface HarnessState {
  appUrl: string
  email: string
  password: string
  mockOllamaUrl: string
}

async function readHarnessState(): Promise<HarnessState> {
  const raw = await fs.readFile(E2E_STATE_FILE, 'utf8')
  return JSON.parse(raw) as HarnessState
}

function attachNetworkAndErrorGuards(page: Page, allowedOrigin: string) {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const offOriginRequests: string[] = []
  const failedRequests: string[] = []

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })

  page.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    const requestOrigin = new URL(url).origin
    if (requestOrigin !== allowedOrigin) {
      offOriginRequests.push(url)
    }
  })

  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'failed'}`)
  })

  return {
    assertClean() {
      expect(consoleErrors).toEqual([])
      expect(pageErrors).toEqual([])
      expect(offOriginRequests).toEqual([])
      expect(failedRequests).toEqual([])
    },
  }
}

async function assertLocalFontsLoaded(page: Page) {
  const fontCheck = await page.evaluate(async () => {
    await document.fonts.ready
    const loadedFamilies = new Set<string>()
    for (const face of document.fonts) {
      if (face.status === 'loaded') {
        loadedFamilies.add(face.family.replaceAll('"', '').trim())
      }
    }
    return {
      status: document.fonts.status,
      loadedFamilies: Array.from(loadedFamilies),
    }
  })

  expect(fontCheck.status).toBe('loaded')
  for (const family of REQUIRED_FONT_FAMILIES) {
    expect(fontCheck.loadedFamilies).toContain(family)
  }
}

test('renders unauthenticated /login Blush Paper screen with local fonts and zero errors', async ({
  page,
  baseURL,
}) => {
  const allowedOrigin = new URL(baseURL ?? 'http://127.0.0.1:3199').origin
  const guards = attachNetworkAndErrorGuards(page, allowedOrigin)

  await page.setViewportSize({ width: 1524, height: 727 })

  const loginResponse = await page.goto('/login', { waitUntil: 'networkidle' })
  expect(loginResponse?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Enter the Salon' })).toBeVisible()
  await assertLocalFontsLoaded(page)

  guards.assertClean()
})

test('renders unauthenticated /setup Blush Paper screen with local fonts and zero errors', async ({
  page,
  baseURL,
}) => {
  const allowedOrigin = new URL(baseURL ?? 'http://127.0.0.1:3199').origin
  const guards = attachNetworkAndErrorGuards(page, allowedOrigin)

  await page.setViewportSize({ width: 1524, height: 727 })

  const setupResponse = await page.goto('/setup', { waitUntil: 'networkidle' })
  expect(setupResponse?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await assertLocalFontsLoaded(page)

  guards.assertClean()
})

test.describe.serial('authenticated salon viewports', () => {
  let sessionCookies: Cookie[] = []

  for (const viewport of VIEWPORTS) {
    test(`renders authenticated salon ${viewport.name} (${viewport.width}x${viewport.height}) with local fonts and zero errors`, async ({
      page,
      baseURL,
    }) => {
      const allowedOrigin = new URL(baseURL ?? 'http://127.0.0.1:3199').origin
      const guards = attachNetworkAndErrorGuards(page, allowedOrigin)
      const harness = await readHarnessState()

      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      if (sessionCookies.length === 0) {
        await page.goto('/login', { waitUntil: 'networkidle' })
        await page.getByLabel('Owner email').fill(harness.email)
        await page.getByLabel('Password').fill(harness.password)
        await page.getByRole('button', { name: 'Sign in as Owner' }).click()
        await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
        sessionCookies = await page.context().cookies()
      } else {
        await page.context().addCookies(sessionCookies)
        await page.goto('/', { waitUntil: 'networkidle' })
      }

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText('Clara Vance').first()).toBeVisible()

      await assertLocalFontsLoaded(page)
      guards.assertClean()
    })
  }
})
