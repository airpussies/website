import { render, screen, waitFor } from "@testing-library/react"
import React from "react"
import Turnierverwaltung from "./turnierverwaltung"
import { UserContext } from "../../context/UserProvider"

jest.mock("../../lib/firebase", () => ({ auth: {}, db: {}, default: {} }))
jest.mock("../../lib/firebase_event", () => ({
  generateEventDocument: jest.fn(),
  watchEvent: jest.fn(),
}))

import { generateEventDocument, watchEvent } from "../../lib/firebase_event"

// what the subscription delivers once the event doc exists
const deliver = evnt => watchEvent.mockImplementation((id, onChange) => (onChange(evnt), () => {}))

const renderTv = (value, props = { event_id: "e1" }) =>
  render(
    <UserContext.Provider value={value}>
      <Turnierverwaltung {...props} />
    </UserContext.Provider>
  )

describe("Turnierverwaltung", () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it("tells anonymous/loading users that the area is for registered users only", () => {
    renderTv({ user: null, isLoading: true })
    expect(
      screen.getByText(
        /Die Turnierverwaltung steht nur registrierten Nutzern zur Verfügung/i
      )
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Registrierung" })).toHaveAttribute(
      "href",
      "/users/signup/"
    )
  })

  it("shows the event editor once the event document exists", async () => {
    generateEventDocument.mockResolvedValue()
    deliver({
      id: "e1",
      teams: {
        "team a": {
          contacted: false,
          spot_confirmed: false,
          fee_payed: false,
          required_female: 0,
          required_male: 0,
          pussies: {},
        },
      },
    })
    renderTv({
      user: { uid: "u1", displayName: "pickup", teams: [] },
      isLoading: false,
    })

    await waitFor(() =>
      expect(generateEventDocument).toHaveBeenCalledWith("e1")
    )
    expect(
      await screen.findByRole("heading", { name: "team a" })
    ).toBeInTheDocument()
  })

  it("lets you add your team straight away on a brand-new event", async () => {
    generateEventDocument.mockResolvedValue()
    deliver({ id: "e1" }) // a freshly created event doc: no teams yet
    renderTv({
      user: { uid: "u1", displayName: "pickup", teams: ["air pussies"] },
      isLoading: false,
    })

    expect(await screen.findByRole("option", { name: "air pussies" })).toBeInTheDocument()
  })
})
