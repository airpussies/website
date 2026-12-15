const createStore = () => ({ docs: new Map(), collections: new Map() })

class FieldPath {
  constructor(...segments) {
    this.segments = segments
  }
}
const DELETE_FIELD = Symbol("deleteField")
const SERVER_TIMESTAMP = Symbol("serverTimestamp")

// Minimal in-memory firebase/firestore mock for the functions the app uses.
// Each function is a jest.fn so tests can assert on calls.
const create = (store = createStore()) => {
  const listeners = new Map() // doc path -> Set of onSnapshot callbacks
  const snapshot = path => {
    const data = store.docs.get(path)
    return {
      exists: () => data !== undefined,
      data: () => (data === undefined ? null : data),
    }
  }
  // every write goes through here, so onSnapshot listeners see it
  const write = (path, data) => {
    store.docs.set(path, data)
    listeners.get(path)?.forEach(cb => cb(snapshot(path)))
  }

  const getDoc = jest.fn(async ref => snapshot(ref.path))
  const onSnapshot = jest.fn((ref, onNext) => {
    if (!listeners.has(ref.path)) listeners.set(ref.path, new Set())
    listeners.get(ref.path).add(onNext)
    onNext(snapshot(ref.path))
    return () => listeners.get(ref.path).delete(onNext)
  })
  const setDoc = jest.fn(async (ref, data) => write(ref.path, { ...data }))
  // updateDoc(ref, data) or updateDoc(ref, fieldPath, value): the latter sets
  // one nested field, creating maps on the way (copy-on-write, like Firestore).
  const updateDoc = jest.fn(async (ref, data, value) => {
    const current = store.docs.get(ref.path) || {}
    if (!(data instanceof FieldPath)) {
      write(ref.path, { ...current, ...data })
      return
    }
    const next = { ...current }
    const parent = data.segments
      .slice(0, -1)
      .reduce((obj, key) => (obj[key] = { ...obj[key] }), next)
    const last = data.segments[data.segments.length - 1]
    if (value === DELETE_FIELD) delete parent[last]
    else parent[last] = value
    write(ref.path, next)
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
    onSnapshot,
    setDoc,
    updateDoc,
    getDocs,
    FieldPath,
    deleteField: () => DELETE_FIELD,
    serverTimestamp: () => SERVER_TIMESTAMP,
  }
}

module.exports = { create, createStore }
