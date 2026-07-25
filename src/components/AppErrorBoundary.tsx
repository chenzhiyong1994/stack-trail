import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Download, RefreshCw } from "lucide-react";
import { downloadEmergencyBackup } from "../storage";

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Stack Trail render failure", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="fatal-error" role="alert">
        <div className="fatal-error-mark"><AlertTriangle size={30} /></div>
        <span className="eyebrow">RECOVERY MODE</span>
        <h1>页面遇到错误，项目数据还在本地。</h1>
        <p>先导出紧急副本，再重新加载。紧急副本保留浏览器中的原始 JSON，不会尝试修改或迁移它。</p>
        <div className="button-row">
          <button className="secondary" onClick={downloadEmergencyBackup}><Download size={17} /> 导出紧急副本</button>
          <button className="primary" onClick={() => window.location.reload()}><RefreshCw size={17} /> 重新加载</button>
        </div>
        <details><summary>错误摘要</summary><pre>{this.state.error.message}</pre></details>
      </main>
    );
  }
}
