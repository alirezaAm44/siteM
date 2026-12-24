import { describe, expect, it } from "vitest";
import {
  PERMISSION_CATALOGUE,
  isLocale,
  isPermissionDefinition,
} from "@miandar/shared";

describe("@miandar/shared permission catalogue (Phase 2 source of truth)", () => {
  it("contains the finance-critical definitions from PERMISSIONS.md", () => {
    expect(isPermissionDefinition("donations", "read_sensitive")).toBe(true);
    expect(isPermissionDefinition("donations", "export")).toBe(true);
    expect(isPermissionDefinition("expenses", "approve")).toBe(true);
    expect(isPermissionDefinition("financial_reports", "publish")).toBe(true);
    expect(isPermissionDefinition("users", "manage_permissions")).toBe(true);
    expect(isPermissionDefinition("donations", "fly_to_moon")).toBe(false);
  });

  it("has no duplicate (resource, action) pairs", () => {
    const keys = PERMISSION_CATALOGUE.map((d) => `${d.resource}:${d.action}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("locale guard accepts fa/ar/en only", () => {
    expect(isLocale("fa")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });
});
