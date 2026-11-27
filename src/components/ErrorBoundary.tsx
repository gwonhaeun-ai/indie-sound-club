import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

function describe(error: Error): { title: string; detail: string } {
  try {
    const info = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
    if (info && info.operationType) {
      return {
        title: '클럽 서버와 권한이 맞지 않아 입장이 중단되었어요',
        detail: `${info.operationType} ${info.path ?? ''} · ${info.error ?? ''}`,
      };
    }
  } catch {
    // not a Firestore error payload
  }
  return { title: '예상치 못한 오류로 클럽 화면을 그리지 못했어요', detail: error.message };
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { title, detail } = describe(this.state.error);
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-[#090b12] px-6">
        <div className="max-w-md w-full bg-[#0e121d] border border-white/10 rounded-2xl p-8 space-y-4 shadow-2xl">
          <p className="text-xs font-medium text-rose-400">인디 사운드 클럽</p>
          <h1 className="font-display text-2xl font-bold text-slate-100 leading-snug">{title}</h1>
          <p className="text-xs text-slate-400 break-all bg-black/30 rounded-lg px-3 py-2 font-mono-num">
            {detail}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-xl transition-colors cursor-pointer"
          >
            다시 입장하기
          </button>
        </div>
      </div>
    );
  }
}
