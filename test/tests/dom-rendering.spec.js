const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

test.describe('AuthorUI DOM Rendering', () => {
  test('renders basic HTML template', async ({ page }) => {
    await evalAUI(page, `
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`<p>Hello World</p>\`)
    `)
    
    const text = await page.locator('p').textContent()
    expect(text).toBe('Hello World')
  })

  test('renders signal values in templates', async ({ page }) => {
    await evalAUI(page, `
      const message = observe('Dynamic Content')
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`<p>\${message}</p>\`)
    `)
    
    const text = await page.locator('p').textContent()
    expect(text).toBe('Dynamic Content')
  })

  test('updates DOM when signal value changes', async ({ page }) => {
    await evalAUI(page, `
      const counter = observe(0)
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`<p>Count: \${counter}</p>\`)
      
      // Change the value
      counter.value = 5
    `)
    
    // Wait for DOM update
    await page.waitForFunction(() => 
      document.querySelector('p').textContent === 'Count: 5'
    )
    
    const text = await page.locator('p').textContent()
    expect(text).toBe('Count: 5')
  })

  test('renders derived signal values', async ({ page }) => {
    await evalAUI(page, `
      const base = observe(10)
      const doubled = base.derive(x => x * 2)
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`<p>Base: \${base}, Doubled: \${doubled}</p>\`)
    `)
    
    const text = await page.locator('p').textContent()
    expect(text).toBe('Base: 10, Doubled: 20')
  })

  test('updates derived signal values in DOM', async ({ page }) => {
    await evalAUI(page, `
      const base = observe(3)
      const squared = base.derive(x => x * x)
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`<p>Result: \${squared}</p>\`)
      
      base.value = 4
    `)
    
    await page.waitForFunction(() => 
      document.querySelector('p').textContent === 'Result: 16'
    )
    
    const text = await page.locator('p').textContent()
    expect(text).toBe('Result: 16')
  })

  test('handles complex nested templates', async ({ page }) => {
    await evalAUI(page, `
      const name = observe('Alice')
      const age = observe(25)
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div class="person">
          <h2>\${name}</h2>
          <p>Age: \${age}</p>
          <div class="details">
            <span>Adult: \${age.derive(a => a >= 18 ? 'Yes' : 'No')}</span>
          </div>
        </div>
      \`)
    `)
    
    const nameText = await page.locator('h2').textContent()
    const ageText = await page.locator('p').textContent()
    const adultText = await page.locator('.details span').textContent()
    
    expect(nameText).toBe('Alice')
    expect(ageText).toBe('Age: 25')
    expect(adultText).toBe('Adult: Yes')
  })

  test('updates complex nested templates reactively', async ({ page }) => {
    await evalAUI(page, `
      const name = observe('Bob')
      const age = observe(16)
      const container = document.createElement('div')
      document.body.appendChild(container)
      
      render(container, html\`
        <div class="person">
          <h2>\${name}</h2>
          <p>Age: \${age}</p>
          <div class="details">
            <span>Adult: \${age.derive(a => a >= 18 ? 'Yes' : 'No')}</span>
          </div>
        </div>
      \`)
      
      // Update values
      name.value = 'Charlie'
      age.value = 20
    `)
    
    await page.waitForFunction(() => 
      document.querySelector('h2').textContent === 'Charlie' &&
      document.querySelector('p').textContent === 'Age: 20' &&
      document.querySelector('.details span').textContent === 'Adult: Yes'
    )
    
    const nameText = await page.locator('h2').textContent()
    const ageText = await page.locator('p').textContent()
    const adultText = await page.locator('.details span').textContent()
    
    expect(nameText).toBe('Charlie')
    expect(ageText).toBe('Age: 20')
    expect(adultText).toBe('Adult: Yes')
  })
})
