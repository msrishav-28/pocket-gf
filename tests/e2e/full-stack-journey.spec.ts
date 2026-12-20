import * as fs from 'node:fs/promises'
import sharp from 'sharp'
import { expect, test } from '@playwright/test'
import { E2E_STATE_FILE } from './global-setup.ts'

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

test('full-stack E2E journey: auth gate, durable chat reload recovery, CR-005 preservation, memory isolation, suggestions, deletion, and UI/a11y invariants', async ({
  page,
}, testInfo) => {
  test.setTimeout(150_000)
  const tag = testInfo.project.name
  const alphaTitle = `E2E Midnight Chapter ${tag}`
  const betaTitle = `E2E Isolated Thread ${tag}`
  const alphaMemory = `E2E_ALPHA_MEMORY_${tag}`
  const harness = await readHarnessState()
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))

  await page.setViewportSize({ width: 1524, height: 727 })

  // 1. Unauthenticated / redirects cleanly to /login without flashing private character data.
  await page.addInitScript(() => {
    const win = window as unknown as { __sawClaraBeforeAuth?: boolean }
    win.__sawClaraBeforeAuth = false
    const observer = new MutationObserver(() => {
      if (window.location.pathname === '/' && document.body?.innerText.includes('Clara Vance')) {
        win.__sawClaraBeforeAuth = true
      }
    })
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true })
    }
  })

  await page.goto('/')
  await page.waitForURL((url) => url.pathname === '/login', { timeout: 15_000 })
  const flashed = await page.evaluate(
    () => (window as unknown as { __sawClaraBeforeAuth?: boolean }).__sawClaraBeforeAuth ?? false,
  )
  expect(flashed).toBe(false)
  await expect(page.getByText(/sign up|register/i)).toHaveCount(0)

  // Sign in as owner.
  await page.getByLabel('Owner email').fill(harness.email)
  await page.getByLabel('Password').fill(harness.password)
  await page.getByRole('button', { name: 'Sign in as Owner' }).click()
  await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })

  // 2. Create named conversation, send message, reload mid-generation, and recover persisted reply.
  await page.getByRole('button', { name: /Write to Clara/i }).click()
  const chamber = page.getByRole('dialog')
  await expect(chamber).toBeVisible()

  await chamber.getByRole('button', { name: /Chapters \(/i }).click()
  const drawer = page.getByRole('dialog', { name: /Threads with Clara/i })
  await expect(drawer).toBeVisible()

  await drawer.getByLabel('Conversation title').fill(alphaTitle)
  await drawer.getByRole('button', { name: 'Start conversation' }).click()
  await expect(drawer).toBeHidden()
  await expect(chamber.getByText(`Clara Vance — ${alphaTitle}`)).toBeVisible()

  const composer = chamber.getByPlaceholder(/Write to Clara/i)
  await composer.fill('Please write slowly SLOW_RELOAD_CHECK')
  await chamber.getByRole('button', { name: 'Send Letter' }).click()

  // Wait until streaming has begun in the UI before reloading mid-generation.
  await expect(chamber.getByText(/Candlelight flickers|Writing live…|Preparing pen…/)).toBeVisible({
    timeout: 10_000,
  })
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })

  // Reopen chamber via keyboard and verify persisted turn, body scroll lock, and Escape focus restoration (CR-026).
  const triggerBtn = page.getByRole('button', { name: /Write to Clara/i }).first()
  await triggerBtn.focus()
  await triggerBtn.press('Enter')
  const recoveredChamber = page.getByRole('dialog')
  await expect(recoveredChamber).toBeVisible()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  await expect(recoveredChamber.getByText('Please write slowly SLOW_RELOAD_CHECK')).toBeVisible()
  await expect(recoveredChamber.getByText('Candlelight flickers across the blush folio.')).toBeVisible({
    timeout: 15_000,
  })

  // Test Escape closes dialog, restores body scroll lock, and restores focus to trigger button (CR-026).
  await page.keyboard.press('Escape')
  await expect(recoveredChamber).toBeHidden()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  await expect(triggerBtn).toBeFocused()

  // 3. Edit character traits/profile -> dirty/Save works, transcript NOT reset (CR-005), and 21+ guard works.
  const devotionSlider = page.locator('#slider-devotion')
  const currentDevotion = await devotionSlider.inputValue()
  const nextDevotion = currentDevotion === '89' ? '83' : '89'
  await devotionSlider.fill(nextDevotion)
  await devotionSlider.dispatchEvent('change')
  await expect(page.getByText('Unsaved edits on blush paper')).toBeVisible()
  await page.getByRole('button', { name: 'Save Character & Scene' }).click()
  await expect(page.getByText('All changes saved to ledger')).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: /Write to Clara/i }).click()
  const chamberAfterEdit = page.getByRole('dialog')
  await expect(chamberAfterEdit.getByText('Please write slowly SLOW_RELOAD_CHECK')).toBeVisible()
  await expect(chamberAfterEdit.getByText('Candlelight flickers across the blush folio.')).toBeVisible()

  // Test Tab boundary wrapping inside CorrespondenceChamberModal (CR-026).
  await page.keyboard.press('Shift+Tab')
  const wrappedBoundary = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')
    return Boolean(dialog && document.activeElement && dialog.contains(document.activeElement))
  })
  expect(wrappedBoundary).toBe(true)
  await page.keyboard.press('Escape')
  await expect(chamberAfterEdit).toBeHidden()

  // Verify 21+ age validation in New Muse creator (CR-014).
  await page.getByRole('button', { name: /Inscribe Custom Muse/i }).click()
  const ageInput = page.getByLabel('Age (21+)')
  await ageInput.fill('20')
  await expect(page.getByText('Adult installation: age must be 21 or older.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Add .* to the Salon/i })).toBeDisabled()
  await page.getByRole('button', { name: /Cancel & Return to Clara Vance/i }).click()

  // 4. Conversation-scoped memory creation, AI suggestions, isolation across conversations, and deletion without resurrection.
  const vault = page.locator('#memory-vault')
  await expect(vault.getByText(alphaTitle).first()).toBeVisible()

  // BlushSelect keyboard navigation (ArrowDown -> Enter -> Escape).
  const categorySelectTrigger = vault.getByRole('combobox').first()
  await categorySelectTrigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(vault.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(vault.getByRole('listbox')).toBeHidden()

  await vault.getByPlaceholder(/What should she remember|She knows that whenever/i).fill(alphaMemory)
  await vault.getByRole('button', { name: 'Seal Memory into Ledger' }).click()
  await expect(vault.getByText(alphaMemory)).toBeVisible({ timeout: 10_000 })

  // Generate on-demand AI memory suggestion (stays pending until approved).
  await vault.getByRole('button', { name: 'Suggest memories' }).click()
  await expect(vault.getByText('E2E_SUGGESTED_MEMORY_CAMELIA')).toBeVisible({ timeout: 10_000 })
  await expect(vault.getByText(/Not active until approved/i)).toBeVisible()

  // Create Conversation B, verify isolation and that pending/foreign memories never enter prompts.
  await page.getByRole('button', { name: /Write to Clara/i }).click()
  const chamberForSwitch = page.getByRole('dialog')
  await chamberForSwitch.getByRole('button', { name: /Chapters \(/i }).click()
  const drawerB = page.getByRole('dialog', { name: /Threads with Clara/i })
  await drawerB.getByLabel('Conversation title').fill(betaTitle)
  await drawerB.getByRole('button', { name: 'Start conversation' }).click()
  await expect(drawerB).toBeHidden()

  const clearPromptsRes = await fetch(`${harness.mockOllamaUrl}/__e2e__/prompts`, { method: 'DELETE' })
  expect(clearPromptsRes.ok).toBe(true)

  await chamberForSwitch.getByPlaceholder(/Write to Clara/i).fill('Tell me a secret')
  await chamberForSwitch.getByRole('button', { name: 'Send Letter' }).click()
  await expect(chamberForSwitch.getByText('Your letter arrived on warm blush paper.')).toBeVisible({
    timeout: 10_000,
  })
  await page.keyboard.press('Escape')

  const capturedPromptsRes = await fetch(`${harness.mockOllamaUrl}/__e2e__/prompts`)
  expect(capturedPromptsRes.ok).toBe(true)
  const capturedPromptsJson = (await capturedPromptsRes.json()) as {
    prompts: Array<{ messages: Array<{ content: string }> }>
  }
  expect(capturedPromptsJson.prompts.length).toBeGreaterThan(0)
  const convBPromptText = capturedPromptsJson.prompts
    .flatMap((p) => p.messages.map((m) => m.content))
    .join('\n')
  expect(convBPromptText).not.toContain(alphaMemory)
  expect(convBPromptText).not.toContain('E2E_SUGGESTED_MEMORY_CAMELIA')

  // Conversation B's Memory Vault does not show Conversation A's memories.
  await expect(vault.getByText(betaTitle).first()).toBeVisible()
  await expect(vault.getByText(alphaMemory)).toHaveCount(0)

  // Switch back to Conversation A, approve suggestion, and delete manual memory via ConfirmDeleteDialog.
  await page.getByRole('button', { name: /Write to Clara/i }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Chapters \(/i }).click()
  const drawerBack = page.getByRole('dialog', { name: /Threads with Clara/i })
  await drawerBack.getByRole('button', { name: new RegExp(`^${alphaTitle}`, 'i') }).click()
  await expect(drawerBack).toBeHidden()
  await page.keyboard.press('Escape')

  await expect(vault.getByText(alphaMemory)).toBeVisible()
  await vault.getByRole('button', { name: /Approve/i }).first().click()
  await expect(vault.getByText(/“E2E_SUGGESTED_MEMORY_CAMELIA”/)).toBeVisible({ timeout: 10_000 })

  const deleteMemBtn = vault
    .locator('article')
    .filter({ hasText: alphaMemory })
    .getByRole('button', { name: 'Delete memory' })
  await deleteMemBtn.click()
  const confirmDialog = page.getByRole('alertdialog')
  await expect(confirmDialog).toBeVisible()
  await confirmDialog.getByRole('button', { name: 'Burn Memory' }).click()
  await expect(confirmDialog).toBeHidden()
  await expect(vault.getByText(alphaMemory)).toHaveCount(0)

  // Reload and confirm deleted memory did not resurrect while approved suggestion persisted in Conversation A.
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: /Write to Clara/i }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /Chapters \(/i }).click()
  const drawerAfterReload = page.getByRole('dialog', { name: /Threads with Clara/i })
  await drawerAfterReload.getByRole('button', { name: new RegExp(`^${alphaTitle}`, 'i') }).click()
  await expect(drawerAfterReload).toBeHidden()
  await page.keyboard.press('Escape')

  await expect(page.locator('#memory-vault').getByText(alphaMemory)).toHaveCount(0)
  await expect(page.locator('#memory-vault').getByText(/E2E_SUGGESTED_MEMORY_CAMELIA/)).toBeVisible()

  // 5. Scrollbar suppression + wheel scroll reachability, Still Cotton mobile resize, reduced motion, 200% zoom.
  const scrollMetrics = await page.evaluate(() => {
    const doc = document.documentElement
    const bodyStyle = window.getComputedStyle(doc)
    return {
      scrollbarWidth: bodyStyle.scrollbarWidth,
      innerMinusClient: window.innerWidth - doc.clientWidth,
      scrollHeight: doc.scrollHeight,
      clientHeight: doc.clientHeight,
    }
  })
  expect(scrollMetrics.scrollbarWidth).toBe('none')
  expect(scrollMetrics.innerMinusClient).toBe(0)
  expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight)

  const beforeWheelY = await page.evaluate(() => window.scrollY)
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, 420)
  await expect.poll(async () => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(
    beforeWheelY,
  )

  // Toggle Still Cotton, resize to 390x844 mobile, verify canvas background is blush (not black CR-027).
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const fluidityBtn = page.getByRole('button', { name: /Paper animation mode:/i })
  await fluidityBtn.click()
  await fluidityBtn.click()
  await expect(page.getByRole('button', { name: /Paper animation mode: Still Cotton/i })).toBeVisible()

  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  const mobileOverflow = await page.evaluate(() => {
    const vw = window.innerWidth
    const offending = [...document.querySelectorAll<HTMLElement>('*')]
      .filter((el) => el.getBoundingClientRect().right > vw + 1)
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().split(' ').slice(0, 3).join('.')}(right=${Math.round(el.getBoundingClientRect().right)})`)
    return { overflow: document.documentElement.scrollWidth - vw, offending }
  })
  expect(mobileOverflow.overflow, `mobile overflow: ${JSON.stringify(mobileOverflow)}`).toBeLessThanOrEqual(1)
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  const cornerClip = await page.screenshot({
    clip: { x: 4, y: 180, width: 16, height: 16 },
    animations: 'disabled',
    timeout: 30_000,
  })
  const stats = await sharp(cornerClip).stats()
  expect(stats.channels[0].mean).toBeGreaterThan(200)
  expect(stats.channels[1].mean).toBeGreaterThan(175)
  expect(stats.channels[2].mean).toBeGreaterThan(175)

  // Verify reduced motion forces canvas into still mode.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(100)
  await expect(page.locator('canvas[data-fluidity-mode]')).toHaveCount(1)
  await expect(page.locator('canvas[data-fluidity-mode]')).toHaveAttribute('data-fluidity-mode', 'still')

  // Verify 200% zoom equivalent viewport (762x364) renders main controls cleanly without breaking layout.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 762, height: 364 })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  // 6. Visit /settings on desktop, verify BlushSelect provider dropdown & opt-in Encrypted Backup lifecycle.
  await page.setViewportSize({ width: 1524, height: 727 })
  await page.goto('/settings', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Provider & Spend Controls' })).toBeVisible({ timeout: 15_000 })
  const settingsDesktopOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(settingsDesktopOverflow).toBeLessThanOrEqual(1)
  await expect(page.getByText('Disabled by default')).toBeVisible()

  const providerTrigger = page.getByRole('combobox').first()
  await providerTrigger.click()
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('Escape')

  const backupOptInCheckbox = page.getByLabel('Enable encrypted snapshots (opt-in)')
  await backupOptInCheckbox.check()
  await page.getByRole('button', { name: 'Save backup policy' }).click()
  await expect(page.getByText('Opt-in enabled')).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: 'Create snapshot now' }).click()
  await expect(page.getByText('Saved Encrypted Snapshots (1)')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('link', { name: 'Download' })).toBeVisible()

  await page.getByRole('button', { name: /Delete encrypted snapshot/i }).first().click()
  const deleteSnapshotDialog = page.getByRole('alertdialog')
  await expect(deleteSnapshotDialog).toBeVisible()
  await deleteSnapshotDialog.getByRole('button', { name: 'Delete snapshot' }).click()
  await expect(page.getByText('Saved Encrypted Snapshots (0)')).toBeVisible({ timeout: 10_000 })

  await backupOptInCheckbox.uncheck()
  await page.getByRole('button', { name: 'Save backup policy' }).click()
  await expect(page.getByText('Disabled by default')).toBeVisible({ timeout: 10_000 })

  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
})
