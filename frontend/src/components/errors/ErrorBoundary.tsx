import { Component, type ErrorInfo, type ReactNode } from "react";
import { CalmError } from "./CalmError";
import { asError } from "./report";

interface Props {
  children: ReactNode;
  /** The whole screen (around the app); else in the page, the bars and menus still working. */
  full?: boolean;
  /** Another page (its path): the crash of the one before is left behind. */
  resetKey?: string;
}

interface State {
  error: Error | null;
  componentStack: string;
}

/**
 * 🛟 A part of the app that crashes (a page that cannot load, a component that throws) shows
 * CalmError instead of a white screen; around a page, the rest of the app keeps working.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: "" };

  static getDerivedStateFromError(thrown: unknown): Partial<State> {
    return { error: asError(thrown) };
  }

  componentDidCatch(thrown: unknown, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? "" });
    console.error("Écran en erreur", thrown);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null, componentStack: "" });
    }
  }

  render() {
    const { error, componentStack } = this.state;
    return error ? <CalmError error={error} componentStack={componentStack} full={this.props.full ?? false} /> : this.props.children;
  }
}
