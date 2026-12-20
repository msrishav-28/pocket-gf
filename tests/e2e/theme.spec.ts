import * as fs from 'node:fs/promises'
import { expect, test, type Cookie, type Page } from '@playwright/test'
import sharp from 'sharp'
import { E2E_STATE_FILE } from './global-setup.ts'

interface HarnessState {
  email: string
  password: string
}

async function readHarnessState(): Promise<HarnessState> {
  const raw = await fs.readFile(E2E_STATE_FILE, 'utf8')
  return JSON.parse(raw) as HarnessState
}

function attachCleanGuards(page: Page, allowedOrigin: string) {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const offOriginRequests: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })
  page.on('request', (req) => {
    const url = req.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== allowedOrigin) offOriginRequests.push(url)
  })

  return {
    assertClean() {
      expect(consoleErrors).toEqual([])
      expect(pageErrors).toEqual([])
      expect(offOriginRequests).toEqual([])
    },
  }
}

async function signIn(page: Page) {
  const harness = await readHarnessState()
  await page.goto('/login', { waitUntil: 'networkidle' })
  await expect(page.getByText('Maison du Désir')).toBeVisible()
  await page.getByLabel('Owner email').fill(harness.email)
  await page.getByLabel('Password').fill(harness.password)
  await page.getByRole('button', { name: 'Sign in as Owner' }).click()
  await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
}

async function analyzeViewportCornerPixels(page: Page) {
  const buffer = await page.screenshot({
    clip: { x: 4, y: 180, width: 24, height: 24 },
    animations: 'disabled',
  })
  const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true })
  const channels = info.channels
  let sumR = 0
  let sumG = 0
  let sumB = 0
  const count = info.width * info.height

  for (let i = 0; i < data.length; i += channels) {
    sumR += data[i] / 255
    sumG += data[i + 1] / 255
    sumB += data[i + 2] / 255
  }

  return {
    avgR: sumR / count,
    avgG: sumG / count,
    avgB: sumB / count,
    avgLuma: (0.2126 * sumR + 0.7152 * sumG + 0.0722 * sumB) / count,
  }
}

async function measureThemeContrast(page: Page) {
  return page.evaluate(() => {
    function parseColor(raw: string): [number, number, number, number] {
      const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(raw)
      if (!m) return [0, 0, 0, 1]
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
    }

    function relativeLuminance(rgb: [number, number, number]): number {
      const lin = rgb.map((c) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    }

    function compositeOver(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
      const a = fg[3]
      return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
      ]
    }

    function contrast(fg: [number, number, number], bg: [number, number, number]): number {
      const l1 = relativeLuminance(fg)
      const l2 = relativeLuminance(bg)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }

    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext('2d')!
    const resolveVarOver = (varName: string, backdrop: [number, number, number]): [number, number, number] => {
      const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim()
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = `rgb(${backdrop[0]}, ${backdrop[1]}, ${backdrop[2]})`
      ctx.fillRect(0, 0, 1, 1)
      ctx.fillStyle = val
      ctx.fillRect(0, 0, 1, 1)
      const p = ctx.getImageData(0, 0, 1, 1).data
      return [p[0], p[1], p[2]]
    }

    const surfaceCanvas = resolveVarOver('--surface-canvas', [255, 255, 255])
    const surfaceInput = resolveVarOver('--surface-input', surfaceCanvas)
    const inkMuted = resolveVarOver('--ink-muted', surfaceInput)
    const plateBg = resolveVarOver('--plate-bg', surfaceCanvas)
    const plateMuted = resolveVarOver('--plate-muted', plateBg)
    const accentBg = resolveVarOver('--accent-primary', surfaceCanvas)
    const onAccent = resolveVarOver('--ink-on-accent', accentBg)
    const plateFocus = resolveVarOver('--plate-focus', plateBg)

    const h1 = document.querySelector('h1')
    const h1Fg = h1 ? parseColor(getComputedStyle(h1).color) : ([0, 0, 0, 1] as [number, number, number, number])
    const bodyEl = document.querySelector('main p')
    const bodyFg = bodyEl ? parseColor(getComputedStyle(bodyEl).color) : ([0, 0, 0, 1] as [number, number, number, number])
    const outlineBtn = document.querySelector('.pill-button-outline')
    const outlineFg = outlineBtn
      ? parseColor(getComputedStyle(outlineBtn).color)
      : ([0, 0, 0, 1] as [number, number, number, number])
    const vaultHeading = document.querySelector('#memory-vault h2')
    const vaultFg = vaultHeading
      ? parseColor(getComputedStyle(vaultHeading).color)
      : ([0, 0, 0, 1] as [number, number, number, number])
    const vaultBody = document.querySelector('#memory-vault p')
    const vaultBodyFg = vaultBody
      ? parseColor(getComputedStyle(vaultBody).color)
      : ([0, 0, 0, 1] as [number, number, number, number])

    return {
      resolvedTheme: document.documentElement.dataset.resolvedTheme,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      headingContrast: contrast(compositeOver(h1Fg, surfaceCanvas), surfaceCanvas),
      bodyContrast: contrast(compositeOver(bodyFg, surfaceCanvas), surfaceCanvas),
      outlineButtonContrast: contrast(compositeOver(outlineFg, surfaceCanvas), surfaceCanvas),
      placeholderContrast: contrast(inkMuted, surfaceInput),
      vaultHeadingContrast: contrast(compositeOver(vaultFg, plateBg), plateBg),
      vaultBodyContrast: contrast(compositeOver(vaultBodyFg, plateBg), plateBg),
      platePlaceholderContrast: contrast(plateMuted, plateBg),
      accentButtonContrast: contrast(onAccent, accentBg),
      plateFocusContrast: contrast(plateFocus, plateBg),
    }
  })
}

test.describe.serial('Blush Light & Midnight Dark theme system', () => {
  let sessionCookies: Cookie[] = []

  test('supports Blush Light and Midnight Dark with zero-flicker reload restore, strict WCAG contrast, and WebGL pixel checks', async ({
    page,
    baseURL,
  }) => {
    const allowedOrigin = new URL(baseURL ?? 'http://127.0.0.1:3199').origin
    const guards = attachCleanGuards(page, allowedOrigin)

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ colorScheme: 'light' })
    await signIn(page)
    sessionCookies = await page.context().cookies()

    // 1. Default Light Mode ("Blush Light") verification with strict >= 4.5:1 AA contrast
    await expect(page.locator('html')).toHaveClass(/\blight\b/)
    await expect(page.locator('[data-theme-toggle="true"]')).toHaveAttribute('aria-pressed', 'false')

    const lightMetrics = await measureThemeContrast(page)
    expect(lightMetrics.resolvedTheme).toBe('light')
    expect(lightMetrics.bodyBg).toBe('rgb(252, 225, 227)')
    expect(lightMetrics.headingContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.bodyContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.outlineButtonContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.placeholderContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.vaultHeadingContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.vaultBodyContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.platePlaceholderContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.accentButtonContrast).toBeGreaterThanOrEqual(4.5)
    expect(lightMetrics.plateFocusContrast).toBeGreaterThanOrEqual(3.0)

    const shaderCanvas = page.locator('canvas[data-theme-mode]')
    await expect(shaderCanvas).toHaveCount(1)
    await expect(shaderCanvas).toHaveAttribute('data-theme-mode', 'light')
    const lightPixels = await analyzeViewportCornerPixels(page)
    expect(lightPixels.avgR).toBeGreaterThan(lightPixels.avgB)
    expect(lightPixels.avgLuma).toBeGreaterThan(0.55)

    // 2. Interactive toggle to Midnight Dark & strict contrast + pixel verification
    await page.locator('[data-theme-toggle="true"]').click()
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await expect(page.locator('[data-theme-toggle="true"]')).toHaveAttribute('aria-pressed', 'true')

    const darkMetrics = await measureThemeContrast(page)
    expect(darkMetrics.resolvedTheme).toBe('dark')
    expect(darkMetrics.bodyBg).toBe('rgb(14, 23, 54)')
    expect(darkMetrics.headingContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.bodyContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.outlineButtonContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.placeholderContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.vaultHeadingContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.vaultBodyContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.platePlaceholderContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.accentButtonContrast).toBeGreaterThanOrEqual(4.5)
    expect(darkMetrics.plateFocusContrast).toBeGreaterThanOrEqual(3.0)

    await expect(shaderCanvas).toHaveAttribute('data-theme-mode', 'dark')
    await page.waitForTimeout(150)
    const darkPixels = await analyzeViewportCornerPixels(page)
    expect(darkPixels.avgB).toBeGreaterThan(darkPixels.avgR)
    expect(darkPixels.avgLuma).toBeGreaterThan(0.01)
    expect(darkPixels.avgLuma).toBeLessThan(0.25)

    // Verify pre-paint zero-flicker reload into Midnight Dark using DOM MutationObserver
    await page.addInitScript(() => {
      const seenClasses: string[] = []
      ;(window as unknown as { __themeClassHistory: string[] }).__themeClassHistory = seenClasses
      const record = () => {
        if (document.documentElement?.className) {
          seenClasses.push(document.documentElement.className)
        }
      }
      record()
      new MutationObserver(record).observe(document, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      })
    })

    await page.reload({ waitUntil: 'networkidle' })
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    const history = await page.evaluate(
      () => (window as unknown as { __themeClassHistory: string[] }).__themeClassHistory,
    )
    expect(history.length).toBeGreaterThan(0)
    expect(history.some((c) => /\blight\b/.test(c))).toBe(false)

    await page.goto('/settings', { waitUntil: 'networkidle' })
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await expect(page.locator('[data-theme-toggle="true"]')).toHaveAttribute('aria-pressed', 'true')

    await page.locator('[data-theme-toggle="true"]').click()
    await expect(page.locator('html')).toHaveClass(/\blight\b/)

    // Stress rapid 5x toggling + modal focus trap containment + zero overflow across mobile & desktop
    await page.goto('/', { waitUntil: 'networkidle' })
    const toggleBtn = page.locator('[data-theme-toggle="true"]')
    await expect(toggleBtn).toBeVisible()
    for (let i = 0; i < 5; i += 1) {
      await toggleBtn.click()
    }
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)

    // Open Correspondence Chamber modal via keyboard in Midnight Dark, assert scroll lock, boundary Tab wrapping & Escape focus restore
    const openChamberBtn = page.getByRole('button', { name: /Begin Correspondence|Open Conversation|Write to/i }).first()
    await openChamberBtn.focus()
    await openChamberBtn.press('Enter')
    const chamberDialog = page.getByRole('dialog').first()
    await expect(chamberDialog).toBeVisible()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')

    // Wait for initial requestAnimationFrame focus inside modal before running Tab trap assertions
    await expect
      .poll(() =>
        page.evaluate(() => {
          const dialog = document.querySelector('[role="dialog"]')
          return Boolean(dialog && document.activeElement && dialog.contains(document.activeElement))
        }),
      )
      .toBe(true)

    const getVisibleDialogFocusBounds = () =>
      page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]')
        if (!dialog) return { activeMatchesFirst: false, activeMatchesLast: false }
        const selector =
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(selector)).filter(
          (el) => el.offsetParent !== null || el === document.activeElement,
        )
        return {
          activeMatchesFirst: Boolean(focusable.length > 0 && document.activeElement === focusable[0]),
          activeMatchesLast: Boolean(focusable.length > 0 && document.activeElement === focusable[focusable.length - 1]),
        }
      })

    // Escaped focus snaps back in; Tab from last wraps to first; Shift+Tab from first wraps to last
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Tab')
    expect((await getVisibleDialogFocusBounds()).activeMatchesFirst).toBe(true)

    await page.keyboard.press('Shift+Tab')
    expect((await getVisibleDialogFocusBounds()).activeMatchesLast).toBe(true)

    await page.keyboard.press('Tab')
    expect((await getVisibleDialogFocusBounds()).activeMatchesFirst).toBe(true)

    await page.keyboard.press('Escape')
    await expect(chamberDialog).toBeHidden()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
    await expect(openChamberBtn).toBeFocused()

    // Verify mobile 390px overflow <= 1px on / and /settings in Midnight Dark & Blush Light
    const inspectOverflow = async () =>
      page.evaluate(() => {
        const vw = window.innerWidth
        const offending = [...document.querySelectorAll<HTMLElement>('*')]
          .filter((el) => el.getBoundingClientRect().right > vw + 1)
          .slice(0, 8)
          .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().split(' ').slice(0, 3).join('.')}(right=${Math.round(el.getBoundingClientRect().right)})`)
        return { overflow: document.documentElement.scrollWidth - vw, offending }
      })

    await page.setViewportSize({ width: 390, height: 844 })
    const homeMob = await inspectOverflow()
    expect(homeMob.overflow, `home mobile overflow: ${JSON.stringify(homeMob)}`).toBeLessThanOrEqual(1)
    await page.goto('/settings', { waitUntil: 'networkidle' })
    const settingsDarkMob = await inspectOverflow()
    expect(settingsDarkMob.overflow, `settings dark mobile overflow: ${JSON.stringify(settingsDarkMob)}`).toBeLessThanOrEqual(1)
    await page.locator('[data-theme-toggle="true"]').click()
    await expect(page.locator('html')).toHaveClass(/\blight\b/)
    const settingsLightMob = await inspectOverflow()
    expect(settingsLightMob.overflow, `settings light mobile overflow: ${JSON.stringify(settingsLightMob)}`).toBeLessThanOrEqual(1)

    guards.assertClean()
  })

  test('honors OS dark preference even with blocked localStorage and renders dark fallback without WebGL', async ({
    browser,
    baseURL,
  }) => {
    const allowedOrigin = new URL(baseURL ?? 'http://127.0.0.1:3199').origin
    const context = await browser.newContext({
      baseURL: allowedOrigin,
      colorScheme: 'dark',
      reducedMotion: 'reduce',
    })

    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new Error('Blocked storage simulation')
        },
      })
      const origGetContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl' || type === 'experimental-webgl' || type === 'webgl2') {
          return null
        }
        return origGetContext.apply(this, [type, ...args] as never)
      } as typeof origGetContext
    })

    const page = await context.newPage()
    const guards = attachCleanGuards(page, allowedOrigin)

    // Unauthenticated /login first under dark OS preference + blocked storage
    await page.goto('/login', { waitUntil: 'networkidle' })
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(14, 23, 54)')

    // Reuse authenticated session cookies from first test so cross-browser suite never trips IP sign-in throttle
    await context.addCookies(sessionCookies)
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await expect(page.locator('[data-paper-fallback="true"]')).toBeVisible()
    await expect(page.locator('canvas[data-fluidity-mode="still"]')).toHaveCount(1)
    const fallbackPixels = await analyzeViewportCornerPixels(page)
    expect(fallbackPixels.avgB).toBeGreaterThan(fallbackPixels.avgR)
    expect(fallbackPixels.avgLuma).toBeLessThan(0.2)

    guards.assertClean()
    await context.close()
  })
})
