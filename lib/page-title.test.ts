// @vitest-environment node
import { expect, test } from "vitest";
import { orgTitle } from "./page-title";

test("names the page and the org", async () => {
  const generateMetadata = orgTitle("Nodes");
  expect(await generateMetadata({ params: Promise.resolve({ org: "acme" }) })).toEqual({
    title: "Nodes · acme",
  });
});

test("decodes route params used in the label", async () => {
  const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Nodes`);
  expect(
    await generateMetadata({ params: Promise.resolve({ org: "acme", name: "web%3A01" }) }),
  ).toEqual({ title: "web:01 · Nodes · acme" });
});

test("shows a malformed escape as it came instead of failing the page", async () => {
  const generateMetadata = orgTitle<{ org: string; name: string }>((p) => p.name);
  expect(
    await generateMetadata({ params: Promise.resolve({ org: "acme", name: "50%" }) }),
  ).toEqual({ title: "50% · acme" });
});
