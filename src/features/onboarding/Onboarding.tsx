import { useState } from "react";
import { ArrowRight, Check, Compass, Mountain, Save } from "lucide-react";
import { abilityDimensions, type AbilityDimension, type AppState } from "../../domain";

export function Onboarding({ onComplete }: { onComplete: (profile: AppState["profile"]) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [careerStage, setCareerStage] = useState("3–5 年产品经验");
  const [goal, setGoal] = useState("独立完成一个可运行产品");
  const [weeklyHours, setWeeklyHours] = useState("6–8 小时");
  const [accepted, setAccepted] = useState(false);
  const [scores, setScores] = useState<Record<AbilityDimension, number>>(
    Object.fromEntries(abilityDimensions.map((item) => [item, 1])) as Record<AbilityDimension, number>,
  );

  const finish = () => {
    if (!name.trim() || !accepted) return;
    onComplete({
      name: name.trim(),
      responsibilityAccepted: accepted,
      diagnosis: {
        careerStage,
        goal,
        weeklyHours,
        scores,
        completedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <main className="onboarding-shell">
      <section className="onboarding-brand">
        <div className="brand-lockup">
          <div className="brand-mark"><Mountain size={22} /></div>
          <strong>STACK TRAIL</strong>
        </div>
        <div className="onboarding-copy">
          <span className="eyebrow light">SELF-TEST EXPEDITION / 01</span>
          <h1>不是再学一门课。<br />是把一个真实产品，<em>走到底。</em></h1>
          <p>用 6–8 周完成问题、方案、Demo、验证与作品集。平台负责给路线和检查点，你负责判断与结果。</p>
        </div>
        <div className="route-sketch" aria-hidden="true">
          <span className="route-dot one" />
          <span className="route-dot two" />
          <span className="route-dot three" />
          <span className="route-dot four" />
          <span className="route-label">START</span>
          <Mountain size={84} strokeWidth={1.2} />
        </div>
        <div className="onboarding-note">单人自测版 · 数据仅保存在当前浏览器 · 可随时导出</div>
      </section>

      <section className="onboarding-form">
        <div className="step-count">0{step + 1} / 03</div>
        {step === 0 ? (
          <div className="form-step">
            <span className="eyebrow">先认识同行者</span>
            <h2>这一次，你想完成什么？</h2>
            <label>
              我该怎么称呼你？
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="你的名字" autoFocus required />
            </label>
            <label>
              当前经验
              <select value={careerStage} onChange={(event) => setCareerStage(event.target.value)}>
                <option>2–3 年产品经验</option>
                <option>3–5 年产品经验</option>
                <option>5–8 年产品经验</option>
                <option>8 年以上，重新训练构建能力</option>
              </select>
            </label>
            <label>
              这轮首要目标
              <select value={goal} onChange={(event) => setGoal(event.target.value)}>
                <option>独立完成一个可运行产品</option>
                <option>补齐设计与开发断点</option>
                <option>沉淀一份可信作品集</option>
                <option>验证一个真实产品想法</option>
              </select>
            </label>
            <label>
              每周可投入
              <select value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)}>
                <option>3–5 小时</option>
                <option>6–8 小时</option>
                <option>9–12 小时</option>
                <option>12 小时以上</option>
              </select>
            </label>
            <button className="primary wide" onClick={() => setStep(1)} disabled={!name.trim()}>
              建立能力基线 <ArrowRight size={18} />
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="form-step">
            <span className="eyebrow">轻量能力诊断</span>
            <h2>你目前能独立做到哪一步？</h2>
            <p className="muted">这不是分数，只是起点假设。L0 不了解，L4 能稳定迁移。</p>
            <div className="diagnosis-grid">
              {abilityDimensions.map((dimension) => (
                <div className="diagnosis-row" key={dimension}>
                  <span>{dimension}</span>
                  <div className="level-picker" role="group" aria-label={`${dimension}自评等级`}>
                    {[0, 1, 2, 3, 4].map((level) => (
                      <button
                        className={scores[dimension] === level ? "selected" : ""}
                        onClick={() => setScores((current) => ({ ...current, [dimension]: level }))}
                        key={level}
                        aria-label={`${dimension} L${level}`}
                        aria-pressed={scores[dimension] === level}
                      >
                        L{level}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="button-row">
              <button className="ghost" onClick={() => setStep(0)}>返回</button>
              <button className="primary" onClick={() => setStep(2)}>确认基线 <ArrowRight size={18} /></button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="form-step responsibility">
            <span className="eyebrow">人机责任边界</span>
            <h2>AI 可以加速执行，不能替你承担判断。</h2>
            <div className="boundary-list">
              <div><Check size={18} /><span><strong>平台负责：</strong>路线、任务、示例、追问和证据检查。</span></div>
              <div><Compass size={18} /><span><strong>你负责：</strong>真实用户、关键取舍、验收和最终结果。</span></div>
              <div><Save size={18} /><span><strong>共同留下：</strong>成果、依据、AI 贡献和修改记录。</span></div>
            </div>
            <label className="check-line">
                <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} required />
              <span>我理解“通过”只表示当前证据达到最低标准，不代表专家认证。</span>
            </label>
            <div className="button-row">
              <button className="ghost" onClick={() => setStep(1)}>返回</button>
              <button className="primary" onClick={finish} disabled={!accepted}>进入路线 <ArrowRight size={18} /></button>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
