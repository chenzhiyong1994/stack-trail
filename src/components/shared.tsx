import { Save } from "lucide-react";
import type { AppState, Submission } from "../domain";

export type UpdateState = (recipe: (draft: AppState) => void) => void;

export function formatDate(value?: string): string {
  if (!value) return "尚未完成";
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(new Date(value));
}

export function SectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="section-title">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

export function StatusPill({ status }: { status: "pending" | "pass" | "revise" }) {
  const labels = { pending: "未检查", pass: "通过", revise: "需修改" };
  return <span className={`status-pill ${status}`}>{labels[status]}</span>;
}

export function SubmissionEditor({
  value,
  onChange,
  compact = false,
}: {
  value: Submission;
  onChange: (next: Submission) => void;
  compact?: boolean;
}) {
  const field = (key: keyof Submission, next: string) =>
    onChange({ ...value, [key]: next, updatedAt: new Date().toISOString() });

  return (
    <div className={`submission-editor ${compact ? "compact" : ""}`}>
      <label className="full">
        成果正文
        <textarea
          value={value.artifact}
          onChange={(event) => field("artifact", event.target.value)}
          placeholder="粘贴成果摘要、关键内容或版本说明。不要提交未脱敏的企业机密。"
        />
      </label>
      <label>
        决策依据
        <textarea
          value={value.rationale}
          onChange={(event) => field("rationale", event.target.value)}
          placeholder="为什么这样取舍？证据改变了什么？"
        />
      </label>
      <label>
        AI 贡献与人工检查
        <textarea
          value={value.aiContribution}
          onChange={(event) => field("aiContribution", event.target.value)}
          placeholder="AI 做了什么？你检查、修改或拒绝了什么？"
        />
      </label>
      <label className="full">
        关联证据
        <textarea
          value={value.evidence}
          onChange={(event) => field("evidence", event.target.value)}
          placeholder="链接、截图说明、访谈编号、测试记录或版本差异；每条尽量可定位。"
        />
      </label>
      <label className="full">
        阶段复盘
        <textarea
          value={value.reflection}
          onChange={(event) => field("reflection", event.target.value)}
          placeholder="一个有效做法、一个失误、下一阶段要改变什么。"
        />
      </label>
      <span className="autosave-note"><Save size={13} /> 输入自动保存于本浏览器</span>
    </div>
  );
}
