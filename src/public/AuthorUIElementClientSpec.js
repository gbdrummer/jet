export default function AuthorUIElementSpec (tag, config, content, { isRoot = false } = {}) {
  if (config?.constructor?.name !== 'Object') [config, content] = [content, config]

  Object.defineProperties(this, {
    config: { get: () => config },
    content: { get: () => content },
    tag: { get: () => tag },
    isRoot: { get: () => isRoot }
  })
}