const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

test.describe('AuthorUI Signals', () => {
  test('creates signal with initial value', async ({ page }) => {
    const result = await evalAUI(page, `
      const signal = observe(42)
      return {
        value: signal.value,
        constructor: signal.constructor.name
      }
    `)
    
    expect(result.value).toBe(42)
    expect(result.constructor).toBe('AuthorUISignal')
  })

  test('updates signal value', async ({ page }) => {
    const result = await evalAUI(page, `
      const signal = observe(10)
      signal.value = 20
      return signal.value
    `)
    
    expect(result).toBe(20)
  })

  test('emits change events on value update', async ({ page }) => {
    const result = await evalAUI(page, `
      const signal = observe(1)
      let changeCount = 0
      let lastValue = null
      
      signal.on('change', (event) => {
        changeCount++
        lastValue = event.detail.newValue
      })
      
      signal.value = 2
      signal.value = 3
      
      return { changeCount, lastValue }
    `)
    
    expect(result.changeCount).toBe(2)
    expect(result.lastValue).toBe(3)
  })

  test('creates derived signal', async ({ page }) => {
    const result = await evalAUI(page, `
      const base = observe(5)
      const derived = base.derive(x => x * 2)
      
      return {
        baseValue: base.value,
        derivedValue: derived.value,
        derivedConstructor: derived.constructor.name
      }
    `)
    
    expect(result.baseValue).toBe(5)
    expect(result.derivedValue).toBe(10)
    expect(result.derivedConstructor).toBe('AuthorUIDerivedSignal')
  })

  test('derived signal updates when parent changes', async ({ page }) => {
    const result = await evalAUI(page, `
      const base = observe(3)
      const derived = base.derive(x => x + 1)
      
      const initialDerived = derived.value
      base.value = 7
      const updatedDerived = derived.value
      
      return { initialDerived, updatedDerived }
    `)
    
    expect(result.initialDerived).toBe(4)
    expect(result.updatedDerived).toBe(8)
  })

  test('derived signal chain updates correctly', async ({ page }) => {
    const result = await evalAUI(page, `
      const a = observe(1)
      const b = a.derive(x => x + 1)
      const c = b.derive(x => x * 2)
      const d = c.derive(x => x + 10)
      
      const initial = { a: a.value, b: b.value, c: c.value, d: d.value }
      
      a.value = 5
      
      const updated = { a: a.value, b: b.value, c: c.value, d: d.value }
      
      return { initial, updated }
    `)
    
    expect(result.initial).toEqual({ a: 1, b: 2, c: 4, d: 14 })
    expect(result.updated).toEqual({ a: 5, b: 6, c: 12, d: 22 })
  })

  test('derived signal emits change events', async ({ page }) => {
    const result = await evalAUI(page, `
      const base = observe(1)
      const derived = base.derive(x => x * 3)
      
      let derivedChangeCount = 0
      let lastDerivedValue = null
      
      derived.on('change', (event) => {
        derivedChangeCount++
        lastDerivedValue = event.detail.newValue
      })
      
      base.value = 4
      
      return { derivedChangeCount, lastDerivedValue }
    `)
    
    expect(result.derivedChangeCount).toBe(1)
    expect(result.lastDerivedValue).toBe(12)
  })

  test('cannot directly set derived signal value', async ({ page }) => {
    const result = await evalAUI(page, `
      const base = observe(1)
      const derived = base.derive(x => x + 1)
      
      try {
        derived.value = 10
        return { error: null }
      } catch (e) {
        return { error: e.message }
      }
    `)
    
    expect(result.error).toContain('Cannot directly set value of derived signal')
  })

  test('supports undo/redo functionality', async ({ page }) => {
    const result = await evalAUI(page, `
      const signal = observe(1)
      signal.value = 2
      signal.value = 3
      
      const beforeUndo = signal.value
      signal.undo()
      const afterFirstUndo = signal.value
      signal.undo()
      const afterSecondUndo = signal.value
      
      signal.redo()
      const afterRedo = signal.value
      
      return { beforeUndo, afterFirstUndo, afterSecondUndo, afterRedo }
    `)
    
    expect(result.beforeUndo).toBe(3)
    expect(result.afterFirstUndo).toBe(2)
    expect(result.afterSecondUndo).toBe(1)
    expect(result.afterRedo).toBe(2)
  })
})
