// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import App from "./App";
import { abilityDimensions, createInitialState, createProject, defaultProjectPlan } from "./domain";
import { Onboarding } from "./features/onboarding/Onboarding";
import { BackupCenter } from "./features/backup/BackupCenter";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { OutcomeTracker } from "./features/outcomes/OutcomeTracker";
import { CareerRelease } from "./features/career/CareerRelease";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

class DenyWriteStorage extends MemoryStorage {
  denyWrites = false;

  override setItem(key: string, value: string) {
    if (this.denyWrites) throw new DOMException("Storage quota exceeded", "QuotaExceededError");
    super.setItem(key, value);
  }
}

async function expectNoStructuralViolations(container: HTMLElement) {
  const result = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
      "landmark-unique": { enabled: false },
    },
  });
  expect(result.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

describe("accessible product shell", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new MemoryStorage());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps onboarding controls named, grouped and keyboard operable", async () => {
    const user = userEvent.setup();
    const view = render(<Onboarding onComplete={vi.fn()} />);
    await expectNoStructuralViolations(view.container);

    await user.type(screen.getByRole("textbox", { name: "我该怎么称呼你？" }), "键盘验收者");
    await user.click(screen.getByRole("button", { name: "建立能力基线" }));
    const level = screen.getByRole("button", { name: "问题发现 L2" });
    await user.click(level);

    expect(level.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("group", { name: "问题发现自评等级" })).toBeTruthy();
  });

  it("traps focus in data recovery, closes with Escape and has no structural axe violations", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const view = render(
      <BackupCenter state={createInitialState()} onClose={onClose} onReplace={vi.fn()} />,
    );
    await expectNoStructuralViolations(view.container);

    const dialog = screen.getByRole("dialog", { name: "备份、预检与恢复" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("关闭数据安全中心");

    await user.tab({ shift: true });
    expect(document.activeElement?.textContent).toContain("选择备份文件");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("offers an emergency export when rendering fails", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Broken = () => {
      throw new Error("render failed");
    };
    render(<AppErrorBoundary><Broken /></AppErrorBoundary>);

    expect(screen.getByRole("alert").textContent).toContain("项目数据还在本地");
    expect(screen.getByRole("button", { name: "导出紧急副本" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "重新加载" })).toBeTruthy();
  });

  it("keeps a direct data export route visible when autosave fails", async () => {
    const user = userEvent.setup();
    const storage = new DenyWriteStorage();
    const state = createInitialState();
    state.profile = {
      name: "故障恢复者",
      responsibilityAccepted: true,
      diagnosis: {
        careerStage: "产品经理",
        goal: "完成独立项目",
        weeklyHours: "8",
        scores: Object.fromEntries(abilityDimensions.map((dimension) => [dimension, 1])) as Record<(typeof abilityDimensions)[number], number>,
        completedAt: "2026-07-26T00:00:00.000Z",
      },
    };
    storage.setItem("stack-trail:v10", JSON.stringify(state));
    storage.denyWrites = true;
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("scrollTo", vi.fn());

    render(<App />);
    const rescue = await screen.findByRole("button", { name: "立即导出" });
    expect(screen.getByRole("status").textContent).toContain("本地保存失败");
    await user.click(rescue);
    expect(await screen.findByRole("dialog", { name: "备份、预检与恢复" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "导出 JSON" })).toBeTruthy();
  });

  it("keeps result metric forms named and structurally accessible", async () => {
    const user = userEvent.setup();
    const state = createInitialState();
    state.project = createProject({
      title: "结果可访问性",
      summary: "验证结果追踪控件具备明确名称",
      plan: defaultProjectPlan(),
    });
    const view = render(<OutcomeTracker state={state} updateState={(mutator) => mutator(state)} />);
    await user.click(screen.getByRole("button", { name: "建立结果指标" }));
    await expectNoStructuralViolations(view.container);

    expect(screen.getByRole("spinbutton", { name: "基线数值" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "目标数值" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "基线测量说明" })).toBeTruthy();
  });

  it("keeps the career release workflow named, grouped and structurally accessible", async () => {
    const user = userEvent.setup();
    const state = createInitialState();
    state.project = createProject({
      title: "求职发布可访问性",
      summary: "验证岗位校准和答辩训练控件具备明确语义。",
      plan: defaultProjectPlan(),
    });
    const view = render(<CareerRelease state={state} updateState={(mutator) => mutator(state)} />);
    await expectNoStructuralViolations(view.container);

    expect(screen.getByRole("navigation", { name: "求职发布包模块" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "岗位描述 / JD" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "希望重点证明的能力（最多 6 项）" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /答辩训练/ }));
    expect(screen.getByRole("textbox", { name: "我的回答" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "自评状态" })).toBeTruthy();
  });
});
