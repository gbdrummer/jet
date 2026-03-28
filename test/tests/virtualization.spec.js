const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

// Helpers run in page context
const scrollToBottom = async (page, selector) => {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (el) el.scrollTop = el.scrollHeight
  }, selector)
}

const getCount = async (page, selector) => await page.locator(selector).count()

// Basic tail-only virtualization behavior
// Structure expected: start, topSentinel, [rows], bottomSentinel, end

test.describe('Virtualized array mapping (tail-only)', () => {
  test('initial window renders and appends on scroll; stays bounded', async ({ page }) => {
    await evalAUI(page, `
      const N = 200
      const arr = observeArray(Array.from({ length: N }, (_, i) => i + 1))
      const container = document.createElement('div')
      document.body.appendChild(container)

      // Fixed-height scroll container so IO roots to it
      container.innerHTML = ''

      render(container, html`
        <div class="root">
          <div class="scroller" style="height: 240px; overflow: auto; border: 1px solid transparent;">
            <div class="pad">
              ${arr.map(i => html`<div class="row">${i}</div>`, {
                virtualize: { batchSize: 20, maxWindow: 40, threshold: 0 }
              })}
            </div>
          </div>
        </div>
      `)

      // Provide some base row CSS for consistent block flow
      const style = document.createElement('style')
      style.textContent = `.row{padding:4px 0;}`
      document.head.appendChild(style)
    `)

    // Initial batch
    await expect(page.locator('.row')).toHaveCount(20)

    // Scroll down to trigger bottom sentinel appends
    await scrollToBottom(page, '.scroller')

    // Wait for at least two batches (<= maxWindow)
    await page.waitForFunction(() => document.querySelectorAll('.row').length >= 40)
    const count1 = await getCount(page, '.row')
    expect(count1).toBeLessThanOrEqual(40)

    // Keep scrolling to try to force more loads; should remain bounded
    for (let i = 0; i < 5; i++) {
      await scrollToBottom(page, '.scroller')
      await page.waitForTimeout(50)
    }
    const count2 = await getCount(page, '.row')
    expect(count2).toBeLessThanOrEqual(40)
  })

  test('batch markers remain bounded by keepBatches', async ({ page }) => {
    await evalAUI(page, `
      const N = 300
      const arr = observeArray(Array.from({ length: N }, (_, i) => i + 1))
      const container = document.createElement('div')
      document.body.appendChild(container)

      const batchSize = 20
      const maxWindow = 80 // keepBatches = ceil(80/20) = 4

      render(container, html`
        <div class="root">
          <div class="scroller" style="height: 240px; overflow: auto; border: 1px solid transparent;">
            <div class="pad">
              ${arr.map(i => html`<div class="row">${i}</div>`, {
                virtualize: { batchSize, maxWindow, threshold: 0 }
              })}
            </div>
          </div>
        </div>
      `)

      const style = document.createElement('style')
      style.textContent = `.row{padding:4px 0;}`
      document.head.appendChild(style)
    `)

    // Load several batches
    for (let i = 0; i < 6; i++) {
      await scrollToBottom(page, '.scroller')
      await page.waitForTimeout(60)
    }

    // Rows should be bounded by maxWindow
    const rowCount = await getCount(page, '.row')
    expect(rowCount).toBeLessThanOrEqual(80)

    // Batch markers should be bounded by keepBatches (4 here)
    const batchCount = await getCount(page, '[data-batch]')
    expect(batchCount).toBeLessThanOrEqual(4)
  })
})
