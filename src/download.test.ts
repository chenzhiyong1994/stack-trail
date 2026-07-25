// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadTextFile, safeDownloadStem } from "./download";

describe("safeDownloadStem", () => {
  it("keeps Chinese project names readable while removing filesystem-reserved characters", () => {
    expect(safeDownloadStem('  门店 / 异常:*?"助手".  ')).toBe("门店 - 异常-助手");
  });

  it("protects empty, reserved, and excessively long names", () => {
    expect(safeDownloadStem("...")).toBe("stack-trail");
    expect(safeDownloadStem("CON")).toBe("_CON");
    expect(Array.from(safeDownloadStem("项".repeat(120)))).toHaveLength(80);
  });

  it("normalizes compatibility characters so repeated exports remain stable", () => {
    expect(safeDownloadStem("Ｓｔａｃｋ　Ｔｒａｉｌ")).toBe("Stack Trail");
  });
});

describe("downloadTextFile", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("clicks a temporary download link and releases the object URL after the click", () => {
    vi.useFakeTimers();
    const createdBlobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      createdBlobs.push(blob);
      return "blob:stack-trail-export";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    downloadTextFile("# 项目案例", "项目案例.md", "text/markdown;charset=utf-8");

    expect(click).toHaveBeenCalledOnce();
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(createdBlobs[0]).toBeInstanceOf(Blob);
    expect(createdBlobs[0]?.type).toBe("text/markdown;charset=utf-8");
    expect(document.querySelector("a")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:stack-trail-export");
  });
});
