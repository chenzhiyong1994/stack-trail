import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  DatabaseBackup,
  Download,
  FileJson,
  History,
  Import,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AppState } from "../../domain";
import {
  createRecoverySnapshot,
  downloadBackup,
  listRecoverySnapshots,
  previewBackup,
  restoreRecoverySnapshot,
  summarizeState,
  type BackupPreview,
  type RecoverySnapshot,
} from "../../storage";
import { formatDate } from "../../components/shared";
import { useDialogFocus } from "../../hooks/useDialogFocus";
import "./backup-center.css";

export function BackupCenter({
  state,
  onClose,
  onReplace,
}: {
  state: AppState;
  onClose: () => void;
  onReplace: (next: AppState, notice: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>(() => listRecoverySnapshots());
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const current = summarizeState(state);
  const dialogRef = useDialogFocus<HTMLElement>(onClose);

  const refreshSnapshots = () => setSnapshots(listRecoverySnapshots());
  const createCheckpoint = () => {
    try {
      createRecoverySnapshot(state, "手动安全点");
      refreshSnapshots();
      setNotice("已保存手动安全点。");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法创建安全点");
    }
  };

  const inspectFile = async (file?: File) => {
    if (!file) return;
    try {
      setPreview(await previewBackup(file));
      setError("");
      setNotice("备份已完成预检，确认摘要后再替换当前数据。");
    } catch (reason) {
      setPreview(null);
      setError(reason instanceof Error ? reason.message : "备份预检失败");
    }
  };

  const importPreview = () => {
    if (!preview) return;
    try {
      createRecoverySnapshot(state, "导入备份前");
      onReplace(preview.state, `已导入 ${preview.fileName}，原数据已保存为恢复点。`);
      setPreview(null);
      refreshSnapshots();
      setNotice(`已导入 ${preview.fileName}，原数据已保存为恢复点。`);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "导入失败，当前数据未修改");
    }
  };

  const restoreSnapshot = (snapshotId: string) => {
    try {
      const restored = restoreRecoverySnapshot(snapshotId);
      onReplace(restored, "已恢复历史安全点；恢复前状态也已自动保存。");
      setPendingRestoreId(null);
      refreshSnapshots();
      setNotice("已恢复历史安全点；恢复前状态也已自动保存。");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "恢复失败，当前数据未修改");
    }
  };

  return (
    <div className="backup-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        ref={dialogRef}
        className="backup-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-title"
        aria-describedby="backup-description"
        tabIndex={-1}
      >
        <header className="backup-header">
          <div><span className="eyebrow">DATA SAFETY</span><h2 id="backup-title">备份、预检与恢复</h2><p id="backup-description">每次替换数据前先留退路；导入文件先看摘要，不用赌一次覆盖。</p></div>
          <button aria-label="关闭数据安全中心" onClick={onClose}><X size={20} /></button>
        </header>

        {notice ? <div className="backup-notice success" role="status"><Check size={16} />{notice}</div> : null}
        {error ? <div className="backup-notice error" role="alert"><AlertTriangle size={16} />{error}</div> : null}

        <div className="backup-current">
          <div><ShieldCheck size={26} /><span>当前本地数据</span><strong>{current.projectTitle}</strong></div>
          <dl>
            <div><dt>任务</dt><dd>{current.taskDone}/{current.taskTotal}</dd></div>
            <div><dt>关卡</dt><dd>{current.passedGates}/4</dd></div>
            <div><dt>证据</dt><dd>{current.evidenceCount}</dd></div>
            <div><dt>决策</dt><dd>{current.decisionCount}</dd></div>
            <div><dt>测试</dt><dd>{current.validationCount}</dd></div>
            <div><dt>迭代</dt><dd>{current.iterationCount}</dd></div>
            <div><dt>指标</dt><dd>{current.outcomeMetricCount}</dd></div>
          </dl>
          <div className="backup-current-actions">
            <button className="secondary" onClick={() => downloadBackup(state)}><Download size={16} /> 导出 JSON</button>
            <button className="primary" onClick={createCheckpoint}><DatabaseBackup size={16} /> 创建安全点</button>
          </div>
        </div>

        <div className="backup-columns">
          <section className="backup-import">
            <div className="backup-section-title"><FileJson size={18} /><div><strong>导入前预检</strong><span>最大 5 MB，只接受可迁移的 Stack Trail JSON</span></div></div>
            <button className="backup-drop" onClick={() => inputRef.current?.click()}>
              <Import size={24} /><strong>选择备份文件</strong><span>选择后不会立刻覆盖</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                void inspectFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {preview ? (
              <article className="backup-preview">
                <header><span>PREVIEW</span><strong>{preview.fileName}</strong><small>{Math.max(1, Math.round(preview.sizeBytes / 1024))} KB · schema v{preview.sourceSchemaVersion || "未知"}</small></header>
                <h3>{preview.summary.projectTitle}</h3>
                <div><span>{preview.summary.taskDone}/{preview.summary.taskTotal} 任务</span><span>{preview.summary.passedGates}/4 关卡</span><span>{preview.summary.evidenceCount} 证据</span><span>{preview.summary.decisionCount} 决策</span><span>{preview.summary.validationCount} 场测试</span><span>{preview.summary.iterationCount} 轮迭代</span><span>{preview.summary.outcomeMetricCount} 项指标</span></div>
                {preview.warnings.map((warning) => <p key={warning}><AlertTriangle size={13} />{warning}</p>)}
                <button className="primary wide" onClick={importPreview}>确认导入并保留当前恢复点</button>
              </article>
            ) : null}
          </section>

          <section className="backup-history">
            <div className="backup-section-title"><History size={18} /><div><strong>历史安全点</strong><span>保护 2 个手动安全点，并滚动保留 5 个自动里程碑</span></div></div>
            <div className="recovery-list">
              {snapshots.length ? snapshots.map((snapshot) => (
                <article key={snapshot.id}>
                  <div className="recovery-icon"><RotateCcw size={15} /></div>
                  <div>
                    <strong>{snapshot.label}</strong>
                    <span>{snapshot.summary.projectTitle} · {snapshot.summary.taskDone}/{snapshot.summary.taskTotal} 任务 · {snapshot.summary.passedGates}/4 关卡 · {snapshot.summary.evidenceCount} 证据 · {snapshot.summary.decisionCount} 决策 · {snapshot.summary.validationCount} 测试 · {snapshot.summary.iterationCount} 轮迭代 · {snapshot.summary.outcomeMetricCount} 项指标</span>
                    <time>{formatDate(snapshot.createdAt)}</time>
                  </div>
                  {pendingRestoreId === snapshot.id ? (
                    <div className="recovery-confirm">
                      <span>恢复后，当前状态也会先保存。</span>
                      <button onClick={() => restoreSnapshot(snapshot.id)}>确认恢复</button>
                      <button onClick={() => setPendingRestoreId(null)}>取消</button>
                    </div>
                  ) : <button onClick={() => setPendingRestoreId(snapshot.id)}>恢复此版本</button>}
                </article>
              )) : <div className="recovery-empty"><DatabaseBackup size={28} /><strong>还没有安全点</strong><p>任务、证据、决策或关卡发生里程碑变化时会自动保留；也可以立即手动创建。</p></div>}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
