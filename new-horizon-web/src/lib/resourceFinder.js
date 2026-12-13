// Resource finder: one searchable list built from the grouped RESOURCES data.
// Search and filtering ported from new-horizon-platform's ResourceFinder,
// rewritten as pure functions so they can be tested without a browser.

export const CATEGORY_LABELS = {
  parole: "Parole & Legal",
  mental: "Mental Health",
  housing: "Housing",
  education: "Education",
};

// Flattens { category: [resource, ...] } into one list; each entry keeps its
// category id and gets a stable key.
export function flattenResources(grouped = {}) {
  return Object.entries(grouped).flatMap(([category, list]) =>
    (list || []).map((r, i) => ({ ...r, category, key: `${category}-${i}` })),
  );
}

// Category ids and tags present in the list, in first-seen order.
export function resourceFacets(list = []) {
  const categories = [...new Set(list.map((r) => r.category).filter(Boolean))];
  const tags = [...new Set(list.map((r) => r.tag).filter(Boolean))];
  return { categories, tags };
}

const norm = (v) => String(v ?? "").toLowerCase();

// query matches name, description, tag or category label (case-insensitive,
// every word must match somewhere); category and tag narrow the list.
export function filterResources(list = [], { query = "", category = "", tag = "" } = {}) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return list.filter((r) => {
    if (category && r.category !== category) return false;
    if (tag && r.tag !== tag) return false;
    if (!words.length) return true;
    const haystack = [r.name, r.desc, r.tag, CATEGORY_LABELS[r.category]].map(norm).join(" ");
    return words.every((w) => haystack.includes(w));
  });
}
