import { Component, type ReactNode } from 'react'
import { Message } from './Message'

export class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <main>
        <Message title="This page could not show the file" detail="Something in it was not expected. Go back to the example company, or try another file.">
          <a className="button" href="./">Show Tarangini Packaging</a>
        </Message>
      </main>
    )
  }
}
