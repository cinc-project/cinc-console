import { describe, expect, it } from "vitest";
import { nodeActivity, type SigningActivity } from "./activity";

const NOW = Date.UTC(2027, 0, 1, 12);
const HOUR = 3_600_000;
const node = (hoursAgo: number | null) => ({
  name: "web01",
  ohaiTime: hoursAgo === null ? null : (NOW - hoursAgo * HOUR) / 1000,
});
const signing = (hoursAgo: number | null, upHours = 100): SigningActivity => ({
  since: NOW - upHours * HOUR,
  clients: new Map([
    [
      "web01",
      {
        version: hoursAgo === null ? null : "1.3",
        lastSigned: hoursAgo === null ? null : NOW - hoursAgo * HOUR,
      },
    ],
  ]),
});

describe("nodeActivity", () => {
  it.each<[string, number | null, SigningActivity | null, string]>([
    ["checked in, contact at the same time", 1, signing(1), "ok"],
    ["contact under 2 h after the check-in", 2, signing(0.1), "ok"],
    ["contact 2 h after the check-in", 2.5, signing(0.5), "failing"],
    ["old check-in, recent contact", 48, signing(0.1), "failing"],
    ["never checked in, but in contact", null, signing(0.1), "failing"],
    ["both old", 240, signing(200), "offline"],
    ["silent for a day after failing for a while", 48, signing(20), "offline"],
    ["never checked in, never in contact", null, signing(null), "offline"],
    ["silent, but the server only just started", 48, signing(null, 3), "missing"],
    ["server without the signing route, late", 48, null, "missing"],
    ["server without the signing route, on time", 1, null, "ok"],
  ])("%s", (_name, checkIn, seen, want) => {
    expect(nodeActivity(node(checkIn), seen, NOW)).toBe(want);
  });

  it("doesn't call a node offline when no client has its name", () => {
    const other: SigningActivity = { since: NOW - 100 * HOUR, clients: new Map() };
    expect(nodeActivity(node(48), other, NOW)).toBe("missing");
  });
});
