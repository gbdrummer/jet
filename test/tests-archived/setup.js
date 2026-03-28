const { port } = require('../package.json').config.aui

module.exports = {
  setup: test => test.beforeEach(({ page }) => page.goto(`http://127.0.0.1:${port}`))
}