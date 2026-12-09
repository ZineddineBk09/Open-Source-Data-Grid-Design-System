import { Component, type ErrorInfo, type ReactNode } from 'react';

interface GridErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  onError?: (error: unknown, context?: string) => void;
}

interface GridErrorBoundaryState {
  error: Error | null;
}

export class GridErrorBoundary extends Component<
  GridErrorBoundaryProps,
  GridErrorBoundaryState
> {
  state: GridErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): GridErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info.componentStack ?? 'render');
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback(this.state.error, this.reset);
      }
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="osdg-error-overlay" role="alert">
          <span>Something went wrong rendering the grid: {this.state.error.message}</span>
          <button type="button" className="osdg-btn" onClick={this.reset}>
            Retry
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
