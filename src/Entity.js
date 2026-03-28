export default function Entity ({ client, config, content, internals }) {
  Object.defineProperties(this, {
    client: { get: () => client },
    internals: { get: () => internals },

    config: {
      get: () => config,
      set: value => config = value
    },

    content: {
      get: () => content,
      set: value => content = value
    }
  })
}