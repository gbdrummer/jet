const { test, expect } = require('@playwright/test')
const { setup } = require('./setup.js')

setup(test)

test.describe(`Signals`, () => {
  test('Signal returns correct value', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0)

      return sig.constructor.name === 'AuthorUIObserver'
        && sig.value === 0
    })).toBe(true)
  })

  test('Derived Signal returns correct value', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            comp = await sig.derive(v => v + 1)

      return comp.constructor.name === 'AuthorUIObserver'
        && comp.value === sig.value + 1
    })).toBe(true)
  })

  test('Async Derived Signal returns correct value', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            comp = await sig.derive(async v => v + 1)

      return comp.constructor.name === 'AuthorUIObserver'
        && comp.value instanceof Promise
        && await comp.value === sig.value + 1
    })).toBe(true)
  })

  test('Descendent Derived Signal returns correct value', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            comp = await sig.derive(v => v + 1),
            comp2 = await comp.derive(v => v + 1)

      return comp2.constructor.name === 'AuthorUIObserver'
        && comp2.value === sig.value + 2
        && comp2.value === comp.value + 1
    })).toBe(true)
  })

  test('Async Descendent Derived Signal returns correct value', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            comp = await sig.derive(async v => v + 1),
            comp2 = await comp.derive(async v => v + 1)

      return comp2.constructor.name === 'AuthorUIObserver'
        && comp.value instanceof Promise
        && await comp2.value === sig.value + 2
        && await comp2.value === await comp.value + 1
    })).toBe(true)
  })
})