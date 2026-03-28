export default function HTMLTemplateSpec (strings, values = []) {
  Object.defineProperties(this, {
    strings: { get: () => strings },
    values: { get: () => values }
  })
}