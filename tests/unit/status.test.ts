import { describe, expect, it } from "vitest";
import { computeStatus } from "@/lib/status";
import { toIso8601 } from "@/lib/timestamps";

describe("status and timestamps", () => {
  it("computes inactive, active, expired, and disabled", () => {
    expect(
      computeStatus({ disabled: false, expiredFlag: false, expiresAt: null, instanceCount: 0 }),
    ).toBe("inactive");
    expect(
      computeStatus({ disabled: false, expiredFlag: false, expiresAt: null, instanceCount: 1 }),
    ).toBe("active");
    expect(
      computeStatus({
        disabled: false,
        expiredFlag: false,
        expiresAt: "2020-01-01T00:00:00.000Z",
        instanceCount: 1,
        now: new Date("2021-01-01T00:00:00.000Z"),
      }),
    ).toBe("expired");
    expect(
      computeStatus({ disabled: true, expiredFlag: false, expiresAt: null, instanceCount: 1 }),
    ).toBe("disabled");
  });

  it("formats timestamps like the license API examples", () => {
    expect(toIso8601("2021-01-24T14:15:07.000Z")).toBe("2021-01-24T14:15:07.000000Z");
  });
});
