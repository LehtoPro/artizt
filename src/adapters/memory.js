// In-memory store for local dev and tests.
export function memoryStore() {
  const m = new Map();
  return {
    get: async (id) => structuredClone(m.get(id) ?? null),
    put: async (id, v) => { m.set(id, structuredClone(v)); },
    del: async (id) => { m.delete(id); },
    all: async () => [...m.values()].map((v) => structuredClone(v)),
  };
}
