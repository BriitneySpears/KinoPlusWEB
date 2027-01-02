import {Component, type ErrorInfo, type ReactNode} from 'react';
import {BrandLogo} from './BrandLogo';
import {ErrorPage} from './ErrorPage';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error details intentionally suppressed from UI
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({hasError: false});
    window.history.pushState(null, '', '/');
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#F5F5F5]">
          <header className="px-5 py-5 sm:px-8">
            <div className="mx-auto max-w-[1280px]">
              <BrandLogo onClick={this.handleGoHome} />
            </div>
          </header>
          <main className="flex flex-1 items-center justify-center">
            <ErrorPage
              code="500"
              onRetry={this.handleReload}
              retryLabel="Обновить страницу"
              onBack={this.handleGoHome}
            />
          </main>
        </div>
      );
    }

    return this.props.children;
  }
}
