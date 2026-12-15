import { act, fireEvent, render, waitFor, within } from "@testing-library/react"
import React from "react"
import { _store as store, doc, FieldPath, updateDoc } from "firebase/firestore"
import { UserContext } from "../../context/UserProvider"
import { getEventDocument } from "../../lib/firebase_event"
import { Event } from "./event"
import Turnierverwaltung from "./turnierverwaltung"

// Real firebase_event.js against the in-memory Firestore from jest/setup.js.
jest.mock("../../lib/firebase", () => ({ auth: {}, db: {}, default: {} }))

const team = {
  contacted: false,
  spot_confirmed: false,
  fee_payed: false,
  required_female: 5,
  required_male: 5,
  pussies: { anna: { state: "yep", sex: "female" } },
}

// one browser tab: a user looking at the event as it was when the page loaded
const openTab = (displayName, evnt) =>
  render(
    <UserContext.Provider value={{ user: { displayName, teams: [] }, isLoading: false }}>
      <Event evnt={evnt} />
    </UserContext.Provider>
  ).container

describe("two people editing the same team", () => {
  beforeEach(() => {
    store.docs.clear()
    store.docs.set("events/e1", { id: "e1", teams: { airpussies: team } })
  })

  it("keeps both changes when the second one was made on a stale page", async () => {
    const snapshot = await getEventDocument("e1")
    const bertsTab = openTab("bert", snapshot)
    const carlasTab = openTab("carla", snapshot)

    // bert signs up ...
    const bertsRow = within(bertsTab).getByDisplayValue("bert").closest(".field")
    fireEvent.click(within(bertsRow).getByRole("button", { name: "Speichern" }))
    await waitFor(() => expect(store.docs.get("events/e1").teams.airpussies.pussies.bert).toBeDefined())

    // ... then carla, whose page doesn't know about bert, ticks "kontaktiert?"
    fireEvent.click(within(carlasTab).getAllByRole("checkbox")[0])
    await waitFor(() => expect(store.docs.get("events/e1").teams.airpussies.contacted).toBe(true))

    expect(Object.keys(store.docs.get("events/e1").teams.airpussies.pussies).sort()).toEqual(["anna", "bert"])
  })

  it("shows changes someone else makes while the page is open", async () => {
    const carlasPage = render(
      <UserContext.Provider value={{ user: { displayName: "carla", teams: [] }, isLoading: false }}>
        <Turnierverwaltung event_id="e1" />
      </UserContext.Provider>
    ).container
    await within(carlasPage).findByDisplayValue("anna")

    // someone else, in another browser
    const remote = (path, value) =>
      act(() => updateDoc(doc(null, "events/e1"), new FieldPath("teams", "airpussies", ...path), value))
    await remote(["pussies", "bert"], { state: "yep", sex: "male" })
    await remote(["pussies", "anna", "travel"], "Zug am Fr.")
    await remote(["contacted"], true)

    expect(await within(carlasPage).findByDisplayValue("bert")).toBeInTheDocument()
    expect(within(carlasPage).getByDisplayValue("Zug am Fr.")).toBeInTheDocument()
    expect(within(carlasPage).getAllByRole("checkbox")[0]).toBeChecked()
  })
})
