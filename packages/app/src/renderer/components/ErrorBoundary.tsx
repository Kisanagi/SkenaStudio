import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan tampilan yang tidak terduga.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Skena ErrorBoundary]', error, info.componentStack);
  }

  private readonly handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main
          style={{
            padding: 32,
            fontFamily: 'system-ui, sans-serif',
            color: 'var(--text-primary)',
            background: 'var(--bg-root)',
            height: '100vh',
          }}
        >
          <h2 style={{ marginTop: 0 }}>Skena mengalami error tampilan</h2>
          <p style={{ color: 'var(--danger)' }}>{this.state.errorMessage}</p>
          <button className="btn btn-primary" onClick={this.handleReload}>
            Muat Ulang Tampilan
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
