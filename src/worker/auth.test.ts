import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./auth.js";
import { parseCsv, stringifyCsv } from "./csv.js";

describe("PBKDF2 password hashing", () => {
  it("keeps the pbkdf2$iter$salt$hash format and round-trips", async () => {
    const stored = await hashPassword("correct horse");
    expect(stored.startsWith("pbkdf2$100000$")).toBe(true);
    expect(stored.split("$")).toHaveLength(4);
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("wrong", stored)).toBe(false);
    expect(await verifyPassword("correct horse", "bcrypt$garbage")).toBe(false);
    expect(await verifyPassword("correct horse", "pbkdf2$abc$!!$??")).toBe(false);
  });

  it("salts each hash differently", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

describe("CSV", () => {
  it("parses quoted fields, BOM and CRLF", () => {
    const rows = parseCsv("\uFEFFname,note\r\n小星,\"a,b\"\r\n小满,\"say \"\"hi\"\"\"\n");
    expect(rows).toEqual([
      { name: "小星", note: "a,b" },
      { name: "小满", note: 'say "hi"' }
    ]);
  });

  it("stringifies with a header even when empty, and round-trips", () => {
    expect(stringifyCsv(["name", "note"], [])).toBe("\uFEFFname,note\n");
    const rows = [{ name: "小星", note: "a,b", visible: true }];
    expect(parseCsv(stringifyCsv(["name", "note", "visible"], rows))).toEqual([
      { name: "小星", note: "a,b", visible: "true" }
    ]);
  });

  it("throws on unterminated quotes", () => {
    expect(() => parseCsv('name\n"小星')).toThrow();
  });
});
