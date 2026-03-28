const { test, expect } = require('@playwright/test');
const { setup } = require('./setup.js');

setup(test);

test.describe('AuthorUIElement #renderChildren', () => {
  test('renders text and element nodes from tree', async ({ page }) => {
    await page.addInitScript(() => {
      window.tree = [
        'Hello',
        ['div', 'World'],
        ['span', 'Test']
      ];
    });

    const result = await page.evaluate(async () => {
      const AuthorUIElement = (await import('authorui')).AuthorUIElement;
      const element = document.createElement('section');
      const authorEl = new AuthorUIElement(null, element, {}, window.tree);
      const rendered = authorEl.render();
      // Collect the structure as an array for easy assertion
      return Array.from(rendered.childNodes).map(node => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        return { tag: node.tagName.toLowerCase(), text: node.textContent };
      });
    });

    expect(result).toEqual([
      'Hello',
      { tag: 'div', text: 'World' },
      { tag: 'span', text: 'Test' }
    ]);
  });
});
