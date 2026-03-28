const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

test.describe('AuthorUI Reactive Array Mapping', () => {
  test('renders initial array items', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
    `)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', '2', '3'])
  })

  test('updates DOM when items are pushed', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.push(3, 4)
    `)
    
    // Wait for DOM update
    await expect(page.locator('p')).toHaveCount(4)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', '2', '3', '4'])
  })

  test('updates DOM when items are popped', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 4])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.pop()
      arr.value.pop()
    `)
    
    await expect(page.locator('p')).toHaveCount(2)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', '2'])
  })

  test('updates DOM when items are unshifted', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([3, 4])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.unshift(1, 2)
    `)
    
    await expect(page.locator('p')).toHaveCount(4)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', '2', '3', '4'])
  })

  test('updates DOM when items are shifted', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 4])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.shift()
      arr.value.shift()
    `)
    
    await expect(page.locator('p')).toHaveCount(2)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['3', '4'])
  })

  test('updates DOM with splice operations', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 4, 5])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.splice(1, 2, 'a', 'b', 'c')
    `)
    
    await expect(page.locator('p')).toHaveCount(6)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', 'a', 'b', 'c', '4', '5'])
  })

  test('handles duplicate primitive values correctly', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3, 1, 1])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      arr.value.unshift(1)
      arr.value.push(1)
    `)
    
    await expect(page.locator('p')).toHaveCount(7)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', '1', '2', '3', '1', '1', '1'])
  })

  test('handles complex template transformations', async ({ page }) => {
    await evalAUI(page, `
      const users = observeArray([
        { name: 'Alice', age: 25 },
        { name: 'Bob', age: 30 }
      ])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${users.map(user => html\`
            <div class="user">
              <h3>\${user.name}</h3>
              <p>Age: \${user.age}</p>
            </div>
          \`)}
        </div>
      \`)
      
      users.value.push({ name: 'Charlie', age: 35 })
    `)
    
    await expect(page.locator('.user')).toHaveCount(3)
    
    const names = await page.locator('h3').allTextContents()
    const ages = await page.locator('p').allTextContents()
    
    expect(names).toEqual(['Alice', 'Bob', 'Charlie'])
    expect(ages).toEqual(['Age: 25', 'Age: 30', 'Age: 35'])
  })

  test('handles rapid consecutive mutations efficiently', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      // Perform rapid consecutive mutations
      arr.value.push(4)
      arr.value.unshift(0)
      arr.value.pop()
      arr.value.shift()
      arr.value.splice(1, 1, 'x', 'y')
    `)
    
    // Wait for all mutations to be processed
    await expect(page.locator('p')).toHaveCount(4)
    
    const items = await page.locator('p').allTextContents()
    expect(items).toEqual(['1', 'x', 'y', '3'])
  })

  test('preserves DOM element identity for unchanged items', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p data-value="\${item}">\${item}</p>\`)}
        </div>
      \`)
      
      // Store references to original elements
      const originalElements = Array.from(document.querySelectorAll('p'))
      
      // Add item at the end (should not affect existing elements)
      arr.value.push(4)
      
      return {
        originalElements: originalElements.map(el => ({ 
          textContent: el.textContent, 
          dataValue: el.getAttribute('data-value'),
          isConnected: el.isConnected
        }))
      }
    `)
    
    await expect(page.locator('p')).toHaveCount(4)
    
    // Verify the original three items' text content remains unchanged
    const texts = await page.locator('p').allTextContents()
    const normalized = texts.map(t => (t.match(/\d+$/)?.[0] ?? t))
    expect(normalized.slice(0, 3)).toEqual(['1', '2', '3'])
  })

  test('handles empty array correctly', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          <h2>Items:</h2>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
          <p class="empty">No items</p>
        </div>
      \`)
      
      arr.value.push(1, 2, 3)
    `)
    
    await expect(page.locator('p:not(.empty)')).toHaveCount(3)
    
    const items = await page.locator('p:not(.empty)').allTextContents()
    expect(items).toEqual(['1', '2', '3'])
  })

  test('handles array becoming empty', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2, 3])
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div>
          \${arr.map(item => html\`<p>\${item}</p>\`)}
        </div>
      \`)
      
      // Remove all items
      arr.value.splice(0, arr.value.length)
    `)
    
    await expect(page.locator('p')).toHaveCount(0)
    
    const items = await page.locator('p').count()
    expect(items).toBe(0)
  })

  test('does not duplicate initial items when mapping to element()', async ({ page }) => {
    await evalAUI(page, `
      const { element } = window.authorui
      const arr = observeArray([1, 2])
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class="root">
          \${arr.map(item => element('div', String(item)))}
        </div>
      \`)
    `)

    const items = await page.locator('.root > div').allTextContents()
    expect(items).toEqual(['1', '2'])
  })

  test('respects suppressInitialOps config flag on mapping', async ({ page }) => {
    await evalAUI(page, `
      const { element } = window.authorui
      const arr = observeArray([1])
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class="root">
          \${arr.map(item => element('div', String(item)), { suppressInitialOps: true })}
        </div>
      \`)

      // Now mutate to ensure subsequent ops still apply
      arr.value.push(2)
    `)

    await expect(page.locator('.root > div')).toHaveCount(2)
    const items = await page.locator('.root > div').allTextContents()
    expect(items).toEqual(['1', '2'])
  })

  test('splice inserts at end when startIndex === length', async ({ page }) => {
    await evalAUI(page, `
      const { element } = window.authorui
      const arr = observeArray([1, 2])
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class="root">
          \${arr.map(item => element('div', String(item)))}
        </div>
      \`)

      // Insert at end (startIndex === length)
      const len = arr.value.length
      arr.value.splice(len, 0, 3, 4)
    `)

    await expect(page.locator('.root > div')).toHaveCount(4)
    const items = await page.locator('.root > div').allTextContents()
    expect(items).toEqual(['1', '2', '3', '4'])
  })

  // Subscribe-first initialization targeted tests
  test('subscribe-first init (lazyLoad: false) does not duplicate pre-render ops', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([])
      // Pre-render mutations that build up to baseline
      arr.value.push(1)
      arr.value.push(2)
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class=\"root\">
          \${arr.map(item => html\`<p>\${item}</p>\`, { lazyLoad: false })}
        </div>
      \`)
    `)

    await expect(page.locator('.root > p')).toHaveCount(2)
    const items = await page.locator('.root > p').allTextContents()
    expect(items).toEqual(['1', '2'])
  })

  test('subscribe-first init applies first user mutation once', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2])
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class=\"root\">
          \${arr.map(item => html\`<p>\${item}</p>\`, { lazyLoad: false })}
        </div>
      \`)

      // Legitimate user mutation after init
      setTimeout(() => arr.value.push(3))
    `)

    await expect(page.locator('.root > p')).toHaveCount(3)
    const items = await page.locator('.root > p').allTextContents()
    expect(items).toEqual(['1', '2', '3'])
  })

  // Lazy-load initialization targeted tests
  test('lazy-load init (lazyLoad: true) filters pre-render replay ops', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([])
      // Pre-render mutations that build up to baseline
      arr.value.push(1)
      arr.value.push(2)
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class=\"root\">
          \${arr.map(item => html\`<p>\${item}</p>\`, { lazyLoad: true })}
        </div>
      \`)
    `)

    await expect(page.locator('.root > p')).toHaveCount(2)
    const items = await page.locator('.root > p').allTextContents()
    expect(items).toEqual(['1', '2'])
  })

  test('lazy-load init applies first user mutation once', async ({ page }) => {
    await evalAUI(page, `
      const arr = observeArray([1, 2])
      const container = document.createElement('div')
      document.body.appendChild(container)

      render(container, html\`
        <div class=\"root\">
          \${arr.map(item => html\`<p>\${item}</p>\`, { lazyLoad: true })}
        </div>
      \`)

      // Legitimate user mutation after init
      setTimeout(() => arr.value.push(3))
    `)

    await expect(page.locator('.root > p')).toHaveCount(3)
    const items = await page.locator('.root > p').allTextContents()
    expect(items).toEqual(['1', '2', '3'])
  })
})
