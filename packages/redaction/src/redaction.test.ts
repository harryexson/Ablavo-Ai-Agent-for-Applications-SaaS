import { describe, expect, it } from "vitest";
import { clampRegion, detectSensitive, ffmpegRedactionFilter, redactText, regionsFromOcr } from "./index";

// Every secret below is synthetic. Key-shaped values are assembled at run time so the source file
// itself never contains a complete key-looking literal.
const stripeKey = ["sk", "test", "A1b2C3d4E5f6G7h8I9j0K1l2"].join("_");
const awsKey = "AKIA" + "ABCDEFGHIJKLMNOP";
const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiJ0ZXN0LXVzZXIifQ", "c2lnbmF0dXJlLXZhbHVlLWZvci10ZXN0"].join(".");

const kinds = (t: string) => detectSensitive(t).map((f) => f.kind);

describe("detectSensitive", () => {
  it("finds emails, phones, ids, ip addresses", () => {
    expect(kinds("mail jane.doe+x@example.co.uk now")).toEqual(["email"]);
    expect(kinds("call +1 415-555-0132 today")).toContain("phone");
    expect(kinds("ssn 123-45-6789")).toEqual(["national_id"]);
    expect(kinds("host 192.168.10.45 down")).toEqual(["ip_address"]);
  });

  it("accepts a card number only when the Luhn checksum passes", () => {
    expect(kinds("card 4242 4242 4242 4242")).toEqual(["payment_card"]);
    expect(kinds("card 4242 4242 4242 4241")).not.toContain("payment_card");
    expect(kinds("order 1234567890123")).not.toContain("payment_card");
  });

  it("finds keys, tokens and private keys", () => {
    expect(kinds(`key ${stripeKey}`)).toEqual(["api_key"]);
    expect(kinds(awsKey)).toEqual(["api_key"]);
    expect(kinds(`t=${jwt}`)).toEqual(["jwt"]);
    expect(kinds("Authorization: Bearer abcdef0123456789abcdef")).toEqual(["bearer_token"]);
    expect(kinds("-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBg\n-----END PRIVATE KEY-----")).toEqual(["private_key"]);
  });

  it("redacts only the value of a password assignment", () => {
    const text = "password: hunter2hunter";
    expect(redactText(text)).toBe("password: [REDACTED:password_assignment]");
  });

  it("leaves ordinary text alone", () => {
    expect(detectSensitive("Click Settings, then choose Team members and invite a colleague.")).toEqual([]);
    expect(detectSensitive("Version 2.4.1 released on 2026-01-05")).toEqual([]);
  });

  it("resolves overlaps and keeps the surrounding text", () => {
    const out = redactText(`Contact ${["a", "b"].join("")}@example.com or use ${stripeKey}.`);
    expect(out).toBe("Contact [REDACTED:email] or use [REDACTED:api_key].");
  });
});

describe("regionsFromOcr", () => {
  const word = (text: string, x: number, y = 100, at = 2): { text: string; x: number; y: number; width: number; height: number; at: number } => ({
    text,
    x,
    y,
    width: text.length * 8,
    height: 14,
    at,
  });

  it("covers a card number printed in groups across several words", () => {
    const words = [word("Card:", 10), word("4242", 60), word("4242", 100), word("4242", 140), word("4242", 180), word("Total", 10, 300)];
    const regions = regionsFromOcr(words, 2);
    expect(regions).toHaveLength(1);
    expect(regions[0]!.reason).toBe("payment_card");
    expect(regions[0]!.x).toBe(58);
    expect(regions[0]!.x + regions[0]!.width).toBeGreaterThanOrEqual(180 + 32);
    expect(regions[0]).toMatchObject({ from: 2, to: 3 });
  });

  it("returns nothing for harmless text", () => {
    expect(regionsFromOcr([word("Invite", 10), word("a", 70), word("colleague", 90)])).toEqual([]);
  });
});

describe("ffmpegRedactionFilter", () => {
  it("builds timed solid boxes and clamps to the frame", () => {
    const f = ffmpegRedactionFilter([{ x: -5, y: 10, width: 500, height: 20, from: 1, to: 2.5, reason: "email" }], 100, 100);
    expect(f).toBe("drawbox=x=0:y=10:w=100:h=20:color=black@1:t=fill:enable='between(t,1,2.5)'");
  });

  it("drops regions entirely outside the frame and returns null when nothing remains", () => {
    expect(clampRegion({ x: 500, y: 0, width: 10, height: 10, reason: "manual" }, 100, 100)).toBeNull();
    expect(ffmpegRedactionFilter([], 100, 100)).toBeNull();
  });
});
