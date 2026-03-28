import AuthorUIClient from './AuthorUIClient.js'

export default class AuthorUISignalBinding extends AuthorUIClient {
  constructor (api, signal) {
    super(api, signal.config)
  }
}
