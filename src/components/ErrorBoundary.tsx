// Catches a crash inside one part of the screen (a tab, the audio panel) so the rest of the app keeps going.
// The sound, the looper and the set recorder live outside React, so they keep running through a crash here.
// The last few errors are kept in localStorage 'fretwise-errors' (this browser only) for finding the cause later.
import { Component, type ErrorInfo, type ReactNode } from 'react'

import { saveError } from '../errorLog'

interface Props {
  /** Shown in the message: "The Gig tab hit a problem". */
  name: string
  children: ReactNode
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[Fretwise] ${this.props.name} crashed`, error, info.componentStack)
    saveError(this.props.name, error, `${error.stack ?? ''}\n--- components ---${info.componentStack ?? ''}`)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="crash-card" role="alert">
        <h3>{this.props.name} hit a problem</h3>
        <p>Your sound, loops and set recording keep running. Try again to bring this back; nothing you saved is lost.</p>
        <div className="crash-actions">
          <button className="btn primary" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
          <button className="btn ghost" onClick={() => location.reload()} title="Reloads the app. A set being recorded is offered back afterwards.">
            Reload the app
          </button>
        </div>
        <details>
          <summary>Details</summary>
          <pre>{error.message}</pre>
        </details>
      </div>
    )
  }
}
