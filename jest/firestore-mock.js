const createStore = () => ({ docs: new Map(), collections: new Map() })

class FieldPath {
  constructor(...segments) {
    this.segments = segments
  }
}
const DELETE_FIELD = Symbol("deleteField")

// Minimal in-memory firebase/firestore mock for the functions the app uses.
// Each function is a jest.fn so tests can assert on calls.
const create = (store = createStore()) => {
  const getDoc = jest.fn(async ref => {
    const data = store.docs.get(ref.path)
    return {
      exists: () => data !== undefined,
      data: () => (data === undefined ? null : data),
    }
  })
  const setDoc = jest.fn(async (ref, data) => {
    store.docs.set(ref.path, { ...data })
  })
  // updateDoc(ref, data) or updateDoc(ref, fieldPath, value): the latter sets
  // one nested field, creating maps on the way (copy-on-write, like Firestore).
  const updateDoc = jest.fn(async (ref, data, value) => {
    const current = store.docs.get(ref.path) || {}
    if (!(data instanceof FieldPath)) {
      store.docs.set(ref.path, { ...current, ...data })
      return
    }
    const next = { ...current }
    const parent = data.segments
      .slice(0, -1)
      .reduce((obj, key) => (obj[key] = { ...obj[key] }), next)
    const last = data.segments[data.segments.length - 1]
    if (value === DELETE_FIELD) delete parent[last]
    else parent[last] = value
    store.docs.set(ref.path, next)
  })
  const getDocs = jest.fn(async col => ({
    docs: (store.collections.get(col) || []).map((data, i) => ({
      id: `team_${i}`,
      data: () => data,
    })),
  }))
  return {
    _store: store,
    doc: jest.fn((_db, path) => ({ path })),
    collection: jest.fn((_db, path) => path),
    getDoc,
    setDoc,
    updateDoc,
    getDocs,
    FieldPath,
    deleteField: () => DELETE_FIELD,
  }
}

module.exports = { create, createStore }
