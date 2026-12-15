jest.mock("../lib/firebase", () => ({ auth: {}, db: {}, default: {} }))
jest.mock("firebase/firestore", () => {
  const { create, createStore } = require("../../jest/firestore-mock")
  const store = createStore()
  const fs = create(store)
  return { ...fs, mock: { store } }
})

import {
  generateEventDocument,
  getEventDocument,
  setEventField,
  watchEvent,
} from "../lib/firebase_event"
import { deleteField, FieldPath, setDoc, updateDoc } from "firebase/firestore"
import { mock } from "firebase/firestore"

describe("generateEventDocument", () => {
  beforeEach(() => {
    mock.store.docs.clear()
    jest.clearAllMocks()
  })

  it("creates the event document with the given data", async () => {
    const result = await generateEventDocument("2025_mixed", {
      name: "Mixed Berlin",
    })

    expect(setDoc).toHaveBeenCalledTimes(1)
    expect(mock.store.docs.get("events/2025_mixed")).toEqual({
      id: "2025_mixed",
      name: "Mixed Berlin",
    })
    expect(result).toMatchObject({ id: "2025_mixed", name: "Mixed Berlin" })
  })

  it("does not overwrite an existing event document", async () => {
    mock.store.docs.set("events/e1", { id: "e1", name: "old" })

    const result = await generateEventDocument("e1", { name: "new" })

    expect(setDoc).not.toHaveBeenCalled()
    expect(result).toEqual({ id: "e1", name: "old" })
  })

  it("does nothing for a missing id", async () => {
    await expect(generateEventDocument(null, {})).resolves.toBeUndefined()
    expect(setDoc).not.toHaveBeenCalled()
  })

  it("swallows firestore errors on creation", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {})
    setDoc.mockRejectedValueOnce(new Error("boom"))

    await expect(generateEventDocument("e1", {})).resolves.not.toThrow()
    consoleError.mockRestore()
  })
})

describe("setEventField", () => {
  beforeEach(() => {
    mock.store.docs.clear()
    mock.store.docs.set("events/e1", {
      id: "e1",
      teams: { a: { contacted: false, pussies: { anna: { state: "yep" } } } },
    })
    jest.clearAllMocks()
  })

  it("writes only the given field below teams", async () => {
    await setEventField("e1", ["a", "pussies", "bert"], { state: "maybe" })

    expect(updateDoc).toHaveBeenCalledWith({ path: "events/e1" }, new FieldPath("teams", "a", "pussies", "bert"), {
      state: "maybe",
    })
    expect(mock.store.docs.get("events/e1").teams.a).toEqual({
      contacted: false,
      pussies: { anna: { state: "yep" }, bert: { state: "maybe" } },
    })
  })

  it("removes a field given deleteField()", async () => {
    await setEventField("e1", ["a", "pussies", "anna"], deleteField())

    expect(mock.store.docs.get("events/e1").teams.a).toEqual({ contacted: false, pussies: {} })
  })
})

describe("watchEvent", () => {
  beforeEach(() => {
    mock.store.docs.clear()
    mock.store.docs.set("events/e1", { id: "e1", teams: {} })
  })

  it("reports the event now and after every change, until unsubscribed", async () => {
    const onChange = jest.fn()
    const unsubscribe = watchEvent("e1", onChange)
    expect(onChange).toHaveBeenLastCalledWith({ id: "e1", teams: {} })

    await setEventField("e1", ["a"], { contacted: true })
    expect(onChange).toHaveBeenLastCalledWith({ id: "e1", teams: { a: { contacted: true } } })

    unsubscribe()
    await setEventField("e1", ["b"], {})
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})

describe("getEventDocument", () => {
  beforeEach(() => {
    mock.store.docs.clear()
    jest.clearAllMocks()
  })

  it("returns the event document merged with its id", async () => {
    mock.store.docs.set("events/e1", { name: "Berlin Open" })
    await expect(getEventDocument("e1")).resolves.toEqual({
      id: "e1",
      name: "Berlin Open",
    })
  })

  it("does nothing for a missing id", async () => {
    await expect(getEventDocument(null)).resolves.toBeNull()
  })
})
