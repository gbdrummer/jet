export default function AuthorUITextNodeClient ({ pub }, node) {
  Object.defineProperties(this, {
    ...pub,
    node: { get: () => node },

    value: {
      get: () => node.textContent,
      set: value => node.textContent = value
    }
  })
}