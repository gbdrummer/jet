const { test, expect } = require('@playwright/test')
const { setup, evalAUI } = require('./setup.js')

setup(test)

test.describe('AuthorUI HTML Templates', () => {
  test('creates basic HTML template', async ({ page }) => {
    const result = await evalAUI(page, `
      const template = html\`<p>Hello World</p>\`
      return {
        constructor: template.constructor.name,
        content: template.content
      }
    `)
    
    expect(result.constructor).toBe('AuthorUITemplate')
    expect(result.content).toContain('Hello World')
  })

  test('interpolates string values', async ({ page }) => {
    const result = await evalAUI(page, `
      const name = 'Alice'
      const template = html\`<p>Hello \${name}</p>\`
      return template.content
    `)
    
    expect(result).toContain('Hello Alice')
  })

  test('interpolates signal values', async ({ page }) => {
    const result = await evalAUI(page, `
      const message = observe('Dynamic')
      const template = html\`<p>\${message}</p>\`
      return template.content
    `)
    
    expect(result).toContain('Dynamic')
  })

  test('handles nested templates', async ({ page }) => {
    const result = await evalAUI(page, `
      const inner = html\`<span>Inner</span>\`
      const outer = html\`<div>\${inner}</div>\`
      return outer.content
    `)
    
    expect(result).toContain('<div>')
    expect(result).toContain('<span>Inner</span>')
  })

  test('handles multiple interpolations', async ({ page }) => {
    const result = await evalAUI(page, `
      const first = 'Hello'
      const second = 'World'
      const template = html\`<p>\${first} \${second}!</p>\`
      return template.content
    `)
    
    expect(result).toContain('Hello World!')
  })

  test('handles complex nested structures', async ({ page }) => {
    const result = await evalAUI(page, `
      const title = 'My App'
      const items = ['Item 1', 'Item 2', 'Item 3']
      
      const template = html\`
        <div class="app">
          <h1>\${title}</h1>
          <ul>
            \${items.map(item => html\`<li>\${item}</li>\`).join('')}
          </ul>
        </div>
      \`
      return template.content
    `)
    
    expect(result).toContain('My App')
    expect(result).toContain('Item 1')
    expect(result).toContain('Item 2')
    expect(result).toContain('Item 3')
  })

  test('handles attributes with interpolation', async ({ page }) => {
    const result = await evalAUI(page, `
      const id = 'my-element'
      const className = 'active'
      const template = html\`<div id="\${id}" class="\${className}">Content</div>\`
      return template.content
    `)
    
    expect(result).toContain('id="my-element"')
    expect(result).toContain('class="active"')
  })

  test('handles boolean attributes', async ({ page }) => {
    const result = await evalAUI(page, `
      const disabled = true
      const checked = false
      const template = html\`
        <input type="checkbox" \${disabled ? 'disabled' : ''} \${checked ? 'checked' : ''}>
      \`
      return template.content
    `)
    
    expect(result).toContain('disabled')
    expect(result).not.toContain('checked')
  })

  test('escapes HTML in interpolated values', async ({ page }) => {
    const result = await evalAUI(page, `
      const userInput = '<script>alert("xss")</script>'
      const template = html\`<p>\${userInput}</p>\`
      return template.content
    `)
    
    // Should be escaped to prevent XSS
    expect(result).toContain('&lt;script&gt;')
    expect(result).not.toContain('<script>')
  })

  test('handles empty interpolations gracefully', async ({ page }) => {
    const result = await evalAUI(page, `
      const empty = null
      const undefined_val = undefined
      const template = html\`<p>\${empty} \${undefined_val}</p>\`
      return template.content
    `)
    
    expect(result).toContain('<p>')
    expect(result).toContain('</p>')
  })
})
