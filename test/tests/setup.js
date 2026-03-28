const { port } = require('../package.json').config.aui

module.exports = {
  setup: test => test.beforeEach(async ({ page }) => {
    await page.goto(`http://127.0.0.1:${port}`)
    
    // Wait for AuthorUI to be available
    await page.waitForFunction(() => window.authorui !== undefined)
  }),
  
  // Helper to evaluate AuthorUI code in browser context
  evalAUI: async (page, code) => {
    return await page.evaluate(async (code) => {
      const { observe, observeArray, html, render } = window.authorui
      return await eval(`(async () => { ${code} })()`)
    }, code)
  }
}
