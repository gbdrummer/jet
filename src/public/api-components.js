import { element } from './api-rendering.js'
import { observe } from './api-state.js'

class AuthorUIDialog extends HTMLDialogElement {
  connectedCallback () {
    console.log('WORKS', this)
  }

  open ({ modal = true } = {}) {
    this[`show${modal ? 'Modal' : ''}`]()
  }
}

customElements.define('aui-dialog', AuthorUIDialog, { extends: 'dialog' })


// import AuthorUIComponentSpec from './AuthorUIComponentSpec.js'

// const components = new Map

// function registerComponent (name) {
//   const existing = components.get(name)

//   if (existing) throw new Error(`Component '${name}' is already registered`)

//   components.set(...arguments)
// }

// const component = (name, config) => {
//   const make = components.get(name)

//   if (!make) throw new Error(`Component '${name}' is not registered`)

//   return new AuthorUIComponentSpec({
//     name,
//     config,
//     make
//   })
// }

// registerComponent('AuthorUIDialog', ({ open = false, content }) => {
//   const dialog = observe(null),
//         open = ({ modal = true } = {}) => dialog[`open${modal ? 'Modal' : ''}`](),
//         close = () => dialog.close(),
//         isOpen = observe(open)

//   return {
//     api: {
//       open,
//       close,
//       isOpen,
//     },

//     render: () => element('dialog', {
//       on: {
//         render: ({ target }) => dialog.value = target.element
//       }
//     }, content(dialog, { open, close }))
//   }
// })

// html`
//   ${component('AuthorUIDialog', {
//     open: true,

//     content: () => html`<p>WORKS</p>`
//   })}
// `

// // const AuthorUIDialog = registerComponent('AuthorUIDialog', ({ open = false, content }) => {
// //   const dialog = observe(null),
// //         open = ({ modal = true } = {}) => dialog[`open${modal ? 'Modal' : ''}`](),
// //         close = () => dialog.close(),
// //         isOpen = observe(open)

// //   return {
// //     api: {
// //       open,
// //       close,
// //       isOpen,
// //     },

// //     render: () => element('dialog', {
// //       on: {
// //         render: ({ target }) => dialog.value = target.element
// //       }
// //     }, content(dialog, { open, close }))
// //   }
// // })

// // export const AuthorUIDialog = ({ open = false, content } = {}) => {
// //   let output

// //   const dialog = observe(null),
// //         open = ({ modal = true } = {}) => dialog[`open${modal ? 'Modal' : ''}`](),
// //         close = () => dialog.close(),
// //         isOpen = observe(open)

// //   return new AuthorUIComponentSpec({
// //     config: {
// //       open
// //     },

// //     make: () => ({
// //       api: {
// //         open,
// //         close,
// //         isOpen,
// //       },

// //       render: () => output ? output : (output = element('dialog', {
// //         on: {
// //           render: ({ target }) => dialog.value = target.element
// //         }
// //       }, content(dialog, { open, close })))
// //     })
// //   })
// // }