import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AgroVision UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this section.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) friendly = `Database request failed (${parsed.operationType}): ${parsed.error}`;
      } catch {
        friendly = this.state.message || friendly;
      }

      return (
        <div className="min-h-[50vh] flex items-center justify-center px-6 py-16">
          <div className="max-w-lg w-full rounded-xl border border-[#D4DCD6] dark:border-[#24372D] bg-white dark:bg-[#111B16] p-8 text-center">
            <h2 className="text-xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              Unable to display this view
            </h2>
            <p className="mt-3 text-sm text-[#4A5D52] dark:text-[#A9B8AF] break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
