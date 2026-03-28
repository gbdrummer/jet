export default function TokenListSpec (strings, values) {
  Object.defineProperties(this, {
    strings: { get: () => strings },
    values: { get: () => values }
  })
}