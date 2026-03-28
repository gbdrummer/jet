const { test, expect } = require('@playwright/test')
const { setup } = require('./setup.js')

setup(test)

test.describe(`'html' Template Literal`, () => {
  test('Returns correct values', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { html } = await import('./node_modules/authorui/index.js'),
            template = html`<p>PARAGRAPH</p>`,
            instantiated = await template()

      return template.constructor.name === 'AsyncFunction'
        && instantiated.constructor.name === 'AuthorUITemplate'
    })).toBe(true)
  })
})

test.describe(`'attachRoot' Function`, () => {
  test('Returns correct values', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot } = await import('./node_modules/authorui/index.js'),
            root1 = attachRoot(document.body, 'STRING'),
            root2 = await attachRoot(document.body, 'STRING')

      return root1 instanceof Promise
        && root2.constructor.name === 'AuthorUIRootElement'
    })).toBe(true)
  })

  test('Handles a String as 2nd arg', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot } = await import('./node_modules/authorui/index.js'),
            root = await attachRoot(document.body, 'STRING'),
            { children } = root,
            firstChild = children[0],
            nodes = [...document.body.childNodes],
            firstNode = nodes[0]

      return children.length === 1
        && firstChild.constructor.name === 'AuthorUITextNode'
        && firstChild.value === 'STRING'
        && nodes.length === 1
        && firstNode instanceof Text
        && firstNode.nodeValue === 'STRING'
    })).toBe(true)
  })

  test('Handles a Number as 2nd arg', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot } = await import('./node_modules/authorui/index.js'),
            root = await attachRoot(document.body, 100),
            { children } = root,
            firstChild = children[0],
            nodes = [...document.body.childNodes],
            firstNode = nodes[0]

      return children.length === 1
        && firstChild.constructor.name === 'AuthorUITextNode'
        && firstChild.value === 100
        && nodes.length === 1
        && firstNode instanceof Text
        && firstNode.nodeValue === '100'
    })).toBe(true)
  })

  test('Handles true Boolean as 2nd arg', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot } = await import('./node_modules/authorui/index.js'),
            root = await attachRoot(document.body, true),
            { children } = root,
            firstChild = children[0],
            nodes = [...document.body.childNodes],
            firstNode = nodes[0]

      return children.length === 1
        && firstChild.constructor.name === 'AuthorUITextNode'
        && firstChild.value === true
        && nodes.length === 1
        && firstNode instanceof Text
        && firstNode.nodeValue === 'true'
    })).toBe(true)
  })

  test('Handles false Boolean as 2nd arg', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot } = await import('./node_modules/authorui/index.js'),
            root = await attachRoot(document.body, false),
            { children } = root,
            nodes = [...document.body.childNodes],
            firstNode = nodes[0]

      return children.length === 0
        && nodes.length === 1
        && firstNode instanceof Text 
        && firstNode.nodeValue.trim() === '' // TODO: Determine if this is the correct output for this case
    })).toBe(true)
  })

  test(`Handles 'html' template literal as 2nd arg`, async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot, html } = await import('./node_modules/authorui/index.js'),
            root = await attachRoot(document.body, html`<p>PARAGRAPH</p>`),
            { children } = root,
            template = children[0],
            nodes = [...document.body.children],
            firstNode = nodes[0],
            text = firstNode.childNodes[0]

      return children.length === 1
        && template.constructor.name === 'AuthorUITemplate'
        && template.nodes.length === 1
        && template.nodes[0] instanceof HTMLParagraphElement
        && nodes.length === 1
        && firstNode instanceof HTMLParagraphElement
        && text instanceof Text
        && text.nodeValue === 'PARAGRAPH'
    })).toBe(true)
  })

  test(`Handles Include as 2nd arg`, async ({ page }) => {

  })

  test(`Handles Signal as second arg`, async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot, observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            root = await attachRoot(document.body, sig),
            child = root.children[0],
            text = child.children[0],
            string = `${await sig.value}`

      return child.constructor.name === 'AuthorUIContentBinding'
        && text.constructor.name === 'AuthorUITextNode'
        && text.value === await sig.value
        && text.node.nodeValue === string
        && document.body.childNodes[0].nodeValue === string
    })).toBe(true)
  })

  test(`Handles Computed Signal as second arg`, async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot, observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            comp = await sig.derive(v => v + 1),
            root = await attachRoot(document.body, comp),
            child = root.children[0],
            text = child.children[0]
      
      let string = `${await comp.value}`

      const initialWorks = child.constructor.name === 'AuthorUIContentBinding'
        && text.constructor.name === 'AuthorUITextNode'
        && text.value === await comp.value
        && text.node.nodeValue === string
        && document.body.childNodes[0].nodeValue === string

      sig.value++
      string === `${comp.value}`

      return initialWorks
        && text.value === await comp.value
        && text.node.nodeValue === string
        && document.body.childNodes[0].nodeValue === string
    })).toBe(true)
  })

  test('Handles Signal Binding as 2nd arg', async ({ page }) => {
    expect(await page.evaluate(async () => {
      const { attachRoot, observe } = await import('./node_modules/authorui/index.js'),
            sig = await observe(0),
            root = await attachRoot(document.body, sig.bind(v => `Value: ${v}`)),
            child = root.children[0],
            text = child.children[0],
            string = `Value: ${await sig.value}`

      return child.constructor.name === 'AuthorUIContentBinding'
        && text.constructor.name === 'AuthorUITextNode'
        && text.value === string
        && text.node.nodeValue === string
        && document.body.childNodes[0].nodeValue === string
    })).toBe(true)
  })
})