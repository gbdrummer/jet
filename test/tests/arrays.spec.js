const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

test.describe('AuthorUI Reactive Arrays', () => {
  test('creates observable array with initial values', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      return {
        value: arr.value,
        length: arr.value.length,
        constructor: arr.constructor.name
      }
    `)
    
    expect(result.value).toEqual([1, 2, 3])
    expect(result.length).toBe(3)
    expect(result.constructor).toBe('AuthorUIArrayObserver')
  })

  test('push operation updates array and emits change event', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operation: event.detail.operation,
          items: event.detail.items,
          index: event.detail.index
        })
      })
      
      arr.value.push(3, 4)
      
      return {
        arrayValue: arr.value,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([1, 2, 3, 4])
    expect(result.changeEvents).toHaveLength(1)
    expect(result.changeEvents[0]).toEqual({
      operation: 'push',
      items: [3, 4],
      index: 2
    })
  })

  test('pop operation updates array and emits change event', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operation: event.detail.operation,
          items: event.detail.items,
          index: event.detail.index
        })
      })
      
      const popped = arr.value.pop()
      
      return {
        arrayValue: arr.value,
        poppedValue: popped,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([1, 2])
    expect(result.poppedValue).toBe(3)
    expect(result.changeEvents).toHaveLength(1)
    expect(result.changeEvents[0]).toEqual({
      operation: 'pop',
      items: [3],
      index: 2
    })
  })

  test('unshift operation updates array and emits change event', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([3, 4])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operation: event.detail.operation,
          items: event.detail.items,
          index: event.detail.index
        })
      })
      
      arr.value.unshift(1, 2)
      
      return {
        arrayValue: arr.value,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([1, 2, 3, 4])
    expect(result.changeEvents).toHaveLength(1)
    expect(result.changeEvents[0]).toEqual({
      operation: 'unshift',
      items: [1, 2],
      index: 0
    })
  })

  test('shift operation updates array and emits change event', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operation: event.detail.operation,
          items: event.detail.items,
          index: event.detail.index
        })
      })
      
      const shifted = arr.value.shift()
      
      return {
        arrayValue: arr.value,
        shiftedValue: shifted,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([2, 3])
    expect(result.shiftedValue).toBe(1)
    expect(result.changeEvents).toHaveLength(1)
    expect(result.changeEvents[0]).toEqual({
      operation: 'shift',
      items: [1],
      index: 0
    })
  })

  test('splice operation updates array and emits change event', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 4, 5])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operation: event.detail.operation,
          items: event.detail.items,
          index: event.detail.index,
          deleteCount: event.detail.deleteCount
        })
      })
      
      const spliced = arr.value.splice(1, 2, 'a', 'b', 'c')
      
      return {
        arrayValue: arr.value,
        splicedValues: spliced,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([1, 'a', 'b', 'c', 4, 5])
    expect(result.splicedValues).toEqual([2, 3])
    expect(result.changeEvents).toHaveLength(1)
    expect(result.changeEvents[0]).toEqual({
      operation: 'splice',
      items: ['a', 'b', 'c'],
      index: 1,
      deleteCount: 2
    })
  })

  test('batches multiple synchronous operations', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      let changeEvents = []
      
      arr.on('change', (event) => {
        changeEvents.push({
          operations: event.detail.operations || [{ 
            operation: event.detail.operation,
            items: event.detail.items,
            index: event.detail.index
          }]
        })
      })
      
      // Perform multiple operations synchronously
      arr.value.push(4)
      arr.value.unshift(0)
      arr.value.pop()
      
      // Wait for batching
      await new Promise(resolve => setTimeout(resolve, 0))
      
      return {
        arrayValue: arr.value,
        changeEventCount: changeEvents.length,
        changeEvents
      }
    `)
    
    expect(result.arrayValue).toEqual([0, 1, 2, 3])
    // Should be batched into a single change event
    expect(result.changeEventCount).toBe(1)
  })

  test('handles duplicate primitive values correctly', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 1, 1])
      
      arr.value.unshift(1)
      arr.value.push(1)
      
      return {
        arrayValue: arr.value,
        length: arr.value.length
      }
    `)
    
    expect(result.arrayValue).toEqual([1, 1, 2, 3, 1, 1, 1])
    expect(result.length).toBe(7)
  })

  test('read-only methods do not emit change events', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      let changeCount = 0
      
      arr.on('change', () => changeCount++)
      
      // These should not trigger change events
      arr.value.map(x => x * 2)
      arr.value.filter(x => x > 1)
      arr.value.forEach(x => x)
      arr.value.find(x => x === 2)
      arr.value.includes(2)
      arr.value.indexOf(2)
      arr.value.slice(1, 2)
      
      return { changeCount }
    `)
    
    expect(result.changeCount).toBe(0)
  })

  test('supports undo/redo for array operations', async ({ page }) => {
    const result = await evalAUI(page, `
      const arr = observeArray([1, 2])
      
      arr.value.push(3)
      arr.value.push(4)
      
      const beforeUndo = [...arr.value]
      arr.undo()
      const afterFirstUndo = [...arr.value]
      arr.undo()
      const afterSecondUndo = [...arr.value]
      
      arr.redo()
      const afterRedo = [...arr.value]
      
      return { beforeUndo, afterFirstUndo, afterSecondUndo, afterRedo }
    `)
    
    expect(result.beforeUndo).toEqual([1, 2, 3, 4])
    expect(result.afterFirstUndo).toEqual([1, 2, 3])
    expect(result.afterSecondUndo).toEqual([1, 2])
    expect(result.afterRedo).toEqual([1, 2, 3])
  })
})
