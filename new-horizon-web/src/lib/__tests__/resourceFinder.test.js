// Adapted from new-horizon-platform's ResourceFinder.test.tsx: the filtering
// cases now run against the pure functions behind the Resources page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { flattenResources, resourceFacets, filterResources } from "../resourceFinder.js";
import { RESOURCES } from "../../data/resources.js";

const grouped = {
  mental: [
    { name: "988 Lifeline", desc: "Call or text 988.", tag: "Emergency", url: "https://988lifeline.org" },
    { name: "Peer Groups", desc: "Support groups near you.", tag: "Peer Support", url: "https://example.org/a" },
  ],
  housing: [{ name: "HUD Reentry", desc: "Rental assistance.", tag: "Federal", url: "https://example.org/b" }],
};
const list = flattenResources(grouped);

test("flattens every category and keeps the category id", () => {
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((r) => r.category), ["mental", "mental", "housing"]);
  assert.equal(new Set(list.map((r) => r.key)).size, 3);
});

test("derives the category and tag filter lists from the resources", () => {
  assert.deepEqual(resourceFacets(list), {
    categories: ["mental", "housing"],
    tags: ["Emergency", "Peer Support", "Federal"],
  });
});

test("filters resources by category", () => {
  assert.deepEqual(filterResources(list, { category: "housing" }).map((r) => r.name), ["HUD Reentry"]);
});

test("filters by tag, and an empty tag turns the filter back off", () => {
  assert.deepEqual(filterResources(list, { tag: "Federal" }).map((r) => r.name), ["HUD Reentry"]);
  assert.equal(filterResources(list, { tag: "" }).length, 3);
});

test("search matches name, description, tag and category label", () => {
  assert.deepEqual(filterResources(list, { query: "lifeline" }).map((r) => r.name), ["988 Lifeline"]);
  assert.deepEqual(filterResources(list, { query: "rental" }).map((r) => r.name), ["HUD Reentry"]);
  assert.deepEqual(filterResources(list, { query: "peer support" }).map((r) => r.name), ["Peer Groups"]);
  assert.equal(filterResources(list, { query: "MENTAL health" }).length, 2);
});

test("returns nothing when the filters exclude everything", () => {
  assert.deepEqual(filterResources(list, { query: "lifeline", category: "housing" }), []);
});

test("the real resource list links only to https pages", () => {
  const all = flattenResources(RESOURCES);
  assert.ok(all.length > 0);
  for (const r of all) assert.match(r.url, /^https:\/\//, r.name);
});
