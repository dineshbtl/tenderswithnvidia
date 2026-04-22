import { describe, expect, it, vi } from "vitest";

vi.mock("../supabaseClient", () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn().mockReturnValue({ insert });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } });
  return {
    supabase: {
      auth: { getUser },
      from,
    },
  };
});

import { logActivity } from "../lib/activityLog";
import { extractReferenceCandidatesFromText } from "../lib/tenderDedupe";

describe("extractReferenceCandidatesFromText", () => {
  it("extracts common tender reference formats", () => {
    const text = `
      Tender No: CPWD/2026-27/124
      IFB NO. GEM/2026/B/778899
      NIT No: 734/SCOPE/RC/ABC/2026
      Bid ID: BID-9988
    `;

    const refs = extractReferenceCandidatesFromText(text);

    expect(refs).toContain("CPWD/2026-27/124");
    expect(refs).toContain("GEM/2026/B/778899");
    expect(refs).toContain("734/SCOPE/RC/ABC/2026");
    expect(refs).toContain("BID-9988");
  });

  it("de-duplicates and caps output size", () => {
    const text = Array.from({ length: 20 }, (_, i) => `Tender No: REF/${i}/2026`).join("\n");
    const refs = extractReferenceCandidatesFromText(text);
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs.length).toBeLessThanOrEqual(12);
  });
});

describe("logActivity", () => {
  it("does not throw when insert succeeds", async () => {
    await expect(logActivity("tender_viewed", "tender", "abc-1", { title: "Sample" })).resolves.toBeUndefined();
  });
});
