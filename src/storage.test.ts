import { beforeEach, describe, expect, it, vi } from "vitest";
import { abilityDimensions, addEvidence, createInitialState, createProject, defaultProjectPlan } from "./domain";
import {
  createRecoverySnapshot,
  listRecoverySnapshots,
  loadStateWithReport,
  migrateState,
  previewBackup,
  restoreRecoverySnapshot,
  saveState,
} from "./storage";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

class FaultStorage extends MemoryStorage {
  failedReads = new Set<string>();
  failedWrites = new Set<string>();

  override getItem(key: string) {
    if (this.failedReads.has(key)) throw new DOMException("Storage read denied", "SecurityError");
    return super.getItem(key);
  }

  override setItem(key: string, value: string) {
    if (this.failedWrites.has(key)) throw new DOMException("Storage quota exceeded", "QuotaExceededError");
    super.setItem(key, value);
  }
}

function addProfile(state: ReturnType<typeof createInitialState>) {
  state.profile = {
    name: "恢复测试者",
    responsibilityAccepted: true,
    diagnosis: {
      careerStage: "产品经理",
      goal: "完成独立项目",
      weeklyHours: "8",
      scores: Object.fromEntries(abilityDimensions.map((dimension) => [dimension, 1])) as Record<(typeof abilityDimensions)[number], number>,
      domainBaselines: { product: 1, design: 1, build: 1, quality: 1, operate: 1 },
      anchorDomain: "product",
      completedAt: "2026-07-26T00:00:00.000Z",
    },
  };
}

describe("local data safety", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new MemoryStorage());
  });

  it("migrates the legacy seven-dimension baseline into conservative five-domain hypotheses", () => {
    const legacy = createInitialState() as unknown as Record<string, unknown>;
    legacy.schemaVersion = 10;
    addProfile(legacy as unknown as ReturnType<typeof createInitialState>);
    const profile = legacy.profile as { diagnosis: { scores: Record<string, number>; domainBaselines?: unknown; anchorDomain?: unknown } };
    delete profile.diagnosis.domainBaselines;
    delete profile.diagnosis.anchorDomain;
    profile.diagnosis.scores = {
      问题发现: 4,
      产品方案: 3,
      体验设计: 2,
      "Demo 开发": 1,
      用户验证: 4,
      "AI 协作": 4,
      成果表达: 4,
    };

    const migrated = migrateState(legacy);

    expect(migrated.schemaVersion).toBe(11);
    expect(migrated.profile?.diagnosis.domainBaselines).toEqual({
      product: 3,
      design: 2,
      build: 1,
      quality: 1,
      operate: 0,
    });
    expect(migrated.profile?.diagnosis.anchorDomain).toBe("product");
  });

  it("keeps milestone snapshots and restores without discarding the current state", () => {
    const state = createInitialState();
    saveState(state);
    addProfile(state);
    saveState(state);
    state.project = createProject({
      title: "安全恢复项目",
      summary: "验证每个里程碑都有可恢复版本",
      plan: { ...defaultProjectPlan(), targetUser: "独立产品经理" },
    });
    saveState(state);

    const snapshots = listRecoverySnapshots();
    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    expect(snapshots[0].data).toBe("");

    const emptySnapshot = snapshots.find((snapshot) => snapshot.summary.projectTitle === "尚未创建项目");
    const restored = restoreRecoverySnapshot(emptySnapshot!.id);
    expect(restored.project).toBeNull();
    expect(listRecoverySnapshots().some((snapshot) => snapshot.label === "恢复操作前")).toBe(true);
  });

  it("protects manual safety points while automatic milestones continue rolling", () => {
    const state = createInitialState();
    state.project = createProject({
      title: "长期迭代项目",
      summary: "验证手动安全点不会被频繁自动保存挤掉",
      plan: defaultProjectPlan(),
    });
    saveState(state);
    createRecoverySnapshot(state, "验收前手动安全点");

    for (let index = 1; index <= 7; index += 1) {
      addEvidence(state.project, {
        title: `证据 ${index}`,
        type: "test",
        url: "",
        note: `第 ${index} 次里程碑变化形成的完整测试观察记录。`,
        source: `U0${index}`,
        linkedGateId: "topic",
        linkedTaskId: "topic-user",
        tags: ["恢复测试"],
        stance: "support",
        strength: "strong",
      });
      saveState(state);
    }

    const snapshots = listRecoverySnapshots();
    expect(snapshots.some((snapshot) => snapshot.label === "验收前手动安全点")).toBe(true);
    expect(snapshots.filter((snapshot) => snapshot.kind === "automatic")).toHaveLength(5);
  });

  it("recovers the latest valid safety point when current JSON is corrupted", () => {
    const state = createInitialState();
    addProfile(state);
    state.project = createProject({
      title: "最后可用版本",
      summary: "当前主数据损坏时回到最近安全点",
      plan: defaultProjectPlan(),
    });
    createRecoverySnapshot(state, "关卡前安全点");
    localStorage.setItem("stack-trail:v11", "{broken-json");

    const loaded = loadStateWithReport();
    expect(loaded.source).toBe("recovery");
    expect(loaded.state.project?.title).toBe("最后可用版本");
    expect(loaded.notice).toContain("关卡前安全点");
    expect(localStorage.getItem("stack-trail:corrupt:last")).toBe("{broken-json");
  });

  it("keeps a complete pending write when the main storage commit is interrupted", () => {
    const storage = new FaultStorage();
    vi.stubGlobal("localStorage", storage);
    const state = createInitialState();
    addProfile(state);
    storage.failedWrites.add("stack-trail:v11");

    expect(() => saveState(state)).toThrow("Storage quota exceeded");
    expect(storage.getItem("stack-trail:v11")).toBeNull();
    expect(JSON.parse(storage.getItem("stack-trail:v11:pending")!).profile.name).toBe("恢复测试者");

    storage.failedWrites.clear();
    const loaded = loadStateWithReport();
    expect(loaded.source).toBe("pending");
    expect(loaded.state.profile?.name).toBe("恢复测试者");
    expect(storage.getItem("stack-trail:v11:pending")).toBeNull();
  });

  it("opens with in-memory recovered data when promotion remains blocked", () => {
    const storage = new FaultStorage();
    vi.stubGlobal("localStorage", storage);
    const state = createInitialState();
    addProfile(state);
    storage.setItem("stack-trail:v11:pending", JSON.stringify(state));
    storage.failedWrites.add("stack-trail:v11");

    const loaded = loadStateWithReport();
    expect(loaded.source).toBe("pending");
    expect(loaded.state.profile?.name).toBe("恢复测试者");
    expect(loaded.notice).toContain("内存中恢复");
    expect(loaded.notice).toContain("立即导出备份");
    expect(storage.getItem("stack-trail:v11:pending")).not.toBeNull();
  });

  it("keeps the app usable when the browser denies storage reads", () => {
    const storage = new FaultStorage();
    storage.failedReads.add("stack-trail:v11");
    vi.stubGlobal("localStorage", storage);

    const loaded = loadStateWithReport();
    expect(loaded.source).toBe("empty");
    expect(loaded.state).toEqual(createInitialState());
    expect(loaded.notice).toContain("浏览器阻止读取");
    expect(loaded.notice).toContain("导出备份");
  });

  it("does not leave a failed explicit restore queued for the next reload", () => {
    const storage = new FaultStorage();
    vi.stubGlobal("localStorage", storage);
    const oldState = createInitialState();
    addProfile(oldState);
    oldState.project = createProject({
      title: "恢复目标",
      summary: "一次失败恢复不应在下次刷新悄悄生效",
      plan: defaultProjectPlan(),
    });
    const snapshot = createRecoverySnapshot(oldState, "待恢复版本");
    const current = createInitialState();
    addProfile(current);
    current.profile!.name = "当前版本";
    saveState(current);
    storage.failedWrites.add("stack-trail:v11");

    expect(() => restoreRecoverySnapshot(snapshot.id)).toThrow("Storage quota exceeded");
    expect(storage.getItem("stack-trail:v11:pending")).toBeNull();
    expect(JSON.parse(storage.getItem("stack-trail:v11")!).profile.name).toBe("当前版本");
  });

  it("previews and migrates a backup before replacing current data", async () => {
    const legacy = createInitialState() as unknown as Record<string, unknown>;
    legacy.schemaVersion = 3;
    addProfile(legacy as unknown as ReturnType<typeof createInitialState>);
    const text = JSON.stringify(legacy);
    const file = {
      name: "legacy-v3.json",
      size: text.length,
      text: async () => text,
    } as File;

    const preview = await previewBackup(file);
    expect(preview.state.schemaVersion).toBe(11);
    expect(preview.sourceSchemaVersion).toBe(3);
    expect(preview.warnings[0]).toContain("迁移");
  });

  it("migrates the previous v9 key into schema v11 capability growth state", () => {
    const legacy = createInitialState() as unknown as Record<string, unknown>;
    legacy.schemaVersion = 9;
    addProfile(legacy as unknown as ReturnType<typeof createInitialState>);
    const project = createProject({
      title: "v9 长期项目",
      summary: "旧数据升级后继续使用同一套任务、证据和决策。",
      plan: defaultProjectPlan(),
    }) as unknown as Record<string, unknown>;
    delete project.careerTarget;
    delete project.defensePractices;
    legacy.project = project;
    localStorage.setItem("stack-trail:v9", JSON.stringify(legacy));

    const loaded = loadStateWithReport();

    expect(loaded.source).toBe("legacy");
    expect(loaded.state.schemaVersion).toBe(11);
    expect(loaded.state.project?.careerTarget.roleTitle).toBe("产品经理");
    expect(loaded.state.project?.careerTarget.roleFocus).toEqual(["全链路交付"]);
    expect(loaded.state.project?.defensePractices).toEqual([]);
    expect(localStorage.getItem("stack-trail:v11")).not.toBeNull();
  });

  it("discloses reference repairs during backup preview", async () => {
    const source = createInitialState();
    source.project = createProject({
      title: "引用修复预检",
      summary: "导入前说明自动修复内容",
      plan: defaultProjectPlan(),
    });
    const raw = JSON.parse(JSON.stringify(source)) as Record<string, unknown>;
    const project = raw.project as Record<string, unknown>;
    project.evidence = [];
    project.validationSessions = [{
      id: "session-1",
      participantAlias: "U01",
      segment: "产品经理",
      date: "2026-07-26",
      outcome: "blocked",
      durationMinutes: 5,
      observedBehavior: "参与者没有找到上次任务入口，需要保留原始记录。",
      consentConfirmed: true,
      evidenceId: "missing-evidence",
      phase: "baseline",
      createdAt: "2026-07-26T00:00:00.000Z",
    }];
    project.outcomeMetrics = [{
      id: "broken-metric",
      name: "缺基线指标",
      measurements: [],
    }];
    const gates = project.gates as Record<string, Record<string, unknown>>;
    gates.release.status = "pass";
    project.status = "completed";
    project.published = true;
    const text = JSON.stringify(raw);
    const file = { name: "repair.json", size: text.length, text: async () => text } as File;

    const preview = await previewBackup(file);
    expect(preview.state.project?.evidence.some((item) => item.id === "missing-evidence")).toBe(true);
    expect(preview.state.project?.outcomeMetrics).toEqual([]);
    expect(preview.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining("恢复 1 条缺失证据"),
      expect.stringContaining("1 个缺少基线的结果指标"),
      expect.stringContaining("1 个原通过关卡"),
      expect.stringContaining("案例就绪标记已撤回"),
    ]));
  });

  it("discloses automatic gate rollback when current references are repaired", () => {
    const source = createInitialState();
    source.project = createProject({
      title: "本地修复披露",
      summary: "当前数据修复后不能继续显示旧的通过状态",
      plan: defaultProjectPlan(),
    });
    source.project.decisions.push({
      id: "broken-decision",
      gateId: "release",
      taskId: "release-iterate",
      question: "是否继续扩大验证？",
      options: "继续 / 停止",
      choice: "继续",
      rationale: "旧依据已经不存在",
      evidenceIds: ["missing-evidence"],
      status: "active",
      outcome: "旧结论",
      createdAt: "2026-07-26T00:00:00.000Z",
    });
    source.project.gates.release.status = "pass";
    source.project.gates.release.passedAt = "2026-07-26T00:00:00.000Z";
    source.project.status = "completed";
    source.project.published = true;
    localStorage.setItem("stack-trail:v11", JSON.stringify(source));

    const loaded = loadStateWithReport();
    expect(loaded.source).toBe("current");
    expect(loaded.state.project).toMatchObject({ status: "active", published: false });
    expect(loaded.state.project?.gates.release.status).toBe("revise");
    expect(loaded.state.project?.decisions[0]).toMatchObject({ status: "draft", outcome: "" });
    expect(loaded.notice).toContain("1 个原通过关卡");
    expect(loaded.notice).toContain("案例就绪标记已撤回");
  });

  it("rejects invalid JSON without changing the current store", async () => {
    const state = createInitialState();
    saveState(state);
    const before = localStorage.getItem("stack-trail:v11");
    const file = { name: "not-backup.json", size: 8, text: async () => "not-json" } as File;

    await expect(previewBackup(file)).rejects.toThrow("未修改当前数据");
    expect(localStorage.getItem("stack-trail:v11")).toBe(before);
  });
});
