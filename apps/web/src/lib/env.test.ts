import { afterEach, describe, expect, it, vi } from "vitest";

async function readReactScanFlag(value?: string): Promise<boolean> {
  vi.stubEnv("NEXT_PUBLIC_REACT_SCAN", value);
  vi.resetModules();
  const { env } = await import("./env");
  return env.NEXT_PUBLIC_REACT_SCAN;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("env.NEXT_PUBLIC_REACT_SCAN", () => {
  it.each(["true", "TRUE", " true ", "True"])("turns react-scan on for %j", async (value) => {
    expect(await readReactScanFlag(value)).toBe(true);
  });

  it.each(["1", "", "false", "yes", "on"])("keeps react-scan off for %j", async (value) => {
    expect(await readReactScanFlag(value)).toBe(false);
  });

  it("keeps react-scan off when the variable is not set", async () => {
    expect(await readReactScanFlag()).toBe(false);
  });
});
