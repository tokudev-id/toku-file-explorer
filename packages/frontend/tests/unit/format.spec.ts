import { describe, expect, it } from "vitest";
import { formatBytes } from "@/utils/format";

describe("formatBytes", () => {
  it("renders zero", () => {
    expect(formatBytes(0)).toBe("0 B");
  });

  it("renders bytes without a fraction", () => {
    expect(formatBytes(512)).toBe("512 B");
  });

  it("renders kilobytes with one decimal", () => {
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(248_320)).toBe("242.5 KB");
  });

  it("renders megabytes and gigabytes", () => {
    expect(formatBytes(1_048_576)).toBe("1 MB");
    expect(formatBytes(1_073_741_824)).toBe("1 GB");
  });
});
