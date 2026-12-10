import { describe, expect, it } from "vitest";

import { fernetDecrypt } from "../src/fernet";

// A token made by Python's cryptography.Fernet with key urlsafe_b64(sha256("test-secret-for-vector-only")).
const TOKEN = "gAAAAABrGx9T76r2MTzKftHCT7ExUDpavdrVm_mgyEc8UP37Beye8dHTYUB66CMeQi4sh36WuVmKwNgXIRyMBhOrt_HlEaBYGdKNJNb-UcHxB5Vhfg3K87A=";

describe("fernetDecrypt (Hobby Lifestyle 1.0 Google tokens)", () => {
  it("reads a token made by Python", () => {
    expect(fernetDecrypt(TOKEN, "test-secret-for-vector-only")).toBe("1//refresh-token-example");
  });
  it("returns an empty string for the wrong secret or a damaged token", () => {
    expect(fernetDecrypt(TOKEN, "another-secret")).toBe("");
    expect(fernetDecrypt(TOKEN.slice(0, -4) + "AAAA", "test-secret-for-vector-only")).toBe("");
    expect(fernetDecrypt("not a token", "x")).toBe("");
  });
});
