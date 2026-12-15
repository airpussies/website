import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { Pussie, Pussies } from "./pussie"

jest.mock("../../lib/firebase_event", () => ({
  setEventField: jest.fn(),
}))

import { setEventField } from "../../lib/firebase_event"
import { deleteField, serverTimestamp } from "firebase/firestore"

const fakePussie = {
  state: "yep",
  sex: "female",
  travel: "Train am Sa.",
  accommodation: "Wohnung",
  comment: "bringt den flugball mit",
}

const renderPussie = (overrides = {}) =>
  render(
    <Pussie
      name="anna"
      pussie={fakePussie}
      onClick={e => e.preventDefault()}
      delUser={e => e.preventDefault()}
      {...overrides}
    />
  )

describe("Pussie (single player row)", () => {
  it("renders all fields of the given pussie", () => {
    renderPussie()
    const nameInput = screen.getByDisplayValue("anna")
    expect(nameInput).toBeDisabled()
    expect(screen.getByDisplayValue("Train am Sa.")).toHaveAttribute(
      "name",
      "travel"
    )
    expect(screen.getByDisplayValue("Wohnung")).toHaveAttribute(
      "name",
      "accommodation"
    )
    expect(screen.getByDisplayValue("bringt den flugball mit")).toHaveAttribute(
      "name",
      "comment"
    )

    const select = screen.getAllByRole("combobox")[0]
    expect(select).toHaveValue("yep")
    expect(select.closest(".select")).toHaveClass("is-success")
  })

  it("offers the matchings FMP and MMP", () => {
    renderPussie()
    const matchingSelect = screen.getAllByRole("combobox")[1]
    expect(within(matchingSelect).getByRole("option", { name: "FMP" })).toHaveValue("female")
    expect(within(matchingSelect).getByRole("option", { name: "MMP" })).toHaveValue("male")
    expect(matchingSelect).toHaveValue("female")
  })

  // jsdom shows the first option for an unknown select value (browsers show
  // a blank), so check what a save writes: it must be what the row shows
  it.each([["other"], [undefined]])("treats a stored matching of %s as not set", sex => {
    const onClick = jest.fn()
    renderPussie({ pussie: { ...fakePussie, sex }, onClick })

    fireEvent.change(screen.getByDisplayValue("Train am Sa."), {
      target: { name: "travel", value: "Bus" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }))

    expect(onClick.mock.calls[0][1].entry.sex).toBe("none")
  })

  it("reveals the save button once a field changed and submits the row data", async () => {
    const onClick = jest.fn(e => e.preventDefault())
    renderPussie({ onClick })

    expect(
      screen.queryByRole("button", { name: "Speichern" })
    ).not.toBeInTheDocument()

    fireEvent.change(screen.getByDisplayValue("Train am Sa."), {
      target: { name: "travel", value: "Flug am So." },
    })
    const saveButton = await screen.findByRole("button", { name: "Speichern" })

    fireEvent.click(saveButton)
    expect(onClick).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        name: "anna",
        entry: expect.objectContaining({
          state: "yep",
          sex: "female",
          travel: "Flug am So.",
          accommodation: "Wohnung",
          comment: "bringt den flugball mit",
        }),
      })
    )
  })

  it.each([
    ["yep", "is-success"],
    ["maybe", "is-warning"],
    ["nope", "is-danger"],
  ])("maps state %s to the color %s", (state, color) => {
    renderPussie()
    fireEvent.change(screen.getAllByRole("combobox")[0], {
      target: { name: "state", value: state },
    })
    expect(screen.getAllByRole("combobox")[0].closest(".select")).toHaveClass(
      color
    )
  })

  it("shows the comment as a tooltip on mouse over", () => {
    const longComment = "bringt den flugball und den wasserball mit"
    renderPussie({ pussie: { ...fakePussie, comment: longComment } })
    expect(
      screen.queryByText(longComment, { selector: ".notification" })
    ).not.toBeInTheDocument()

    fireEvent.mouseOver(screen.getByPlaceholderText("Kommentar"))
    expect(
      screen.getByText(longComment, { selector: ".notification" })
    ).toBeInTheDocument()

    fireEvent.mouseOut(screen.getByPlaceholderText("Kommentar"))
    expect(
      screen.queryByText(longComment, { selector: ".notification" })
    ).not.toBeInTheDocument()
  })

  it("deletes the pussie only when the confirm dialog is accepted", () => {
    const delUser = jest.fn(e => e.preventDefault())
    window.confirm = jest.fn(() => true)
    renderPussie({ delUser })

    fireEvent.click(screen.getByRole("button", { name: "Löschen anna" }))
    expect(window.confirm).toHaveBeenCalledWith(
      "Soll 'anna' wirklich gelöscht werden?"
    )
    expect(delUser).toHaveBeenCalled()
  })

  it("does not delete the pussie when the confirm dialog is rejected", () => {
    const delUser = jest.fn()
    window.confirm = jest.fn(() => false)
    renderPussie({ delUser })

    fireEvent.click(screen.getByRole("button", { name: "Löschen anna" }))
    expect(delUser).not.toHaveBeenCalled()
  })

  it("keeps the name editable for pickups", () => {
    renderPussie({ allowDisplayNameChange: true })
    expect(screen.getByDisplayValue("anna")).not.toBeDisabled()
  })
})

describe("Pussies (team roster)", () => {
  const team = {
    contacted: true,
    spot_confirmed: true,
    fee_payed: true,
    required_female: 2,
    required_male: 2,
    pussies: {
      bob: { state: "maybe", sex: "male", comment: "" },
      anna: { state: "yep", sex: "female", comment: "" },
      carla: { state: "nope", sex: "female", comment: "" },
    },
  }
  const evnt = { id: "e1", teams: { airpussies: team } }
  const user = { uid: "u1", displayName: "pickup", teams: ["airpussies"], sex: "female" }

  const renderPussies = (overrides = {}) =>
    render(
      <Pussies
        evnt={evnt}
        team="airpussies"
        current_user={user}
        setError={jest.fn()}
        setDetail={jest.fn()}
        {...overrides}
      />
    )

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it("names each row's selects after its player, without shared ids", () => {
    const { container } = renderPussies()

    const ids = [...container.querySelectorAll("[id]")].map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(screen.getByRole("combobox", { name: "Status anna" })).toHaveValue("yep")
    expect(screen.getByRole("combobox", { name: "Matching bob" })).toHaveValue("male")
    expect(screen.getByRole("combobox", { name: "Status Pickup" })).toHaveValue("yep")
  })

  const savePickup = name => {
    const nameInputs = screen.getAllByPlaceholderText("name")
    const pickupName = nameInputs[nameInputs.length - 1]
    fireEvent.change(pickupName, { target: { name: "name", value: name } })
    fireEvent.click(within(pickupName.closest(".field")).getByRole("button", { name: "Speichern" }))
  }

  it("doesn't let a new row overwrite a player with the same name", () => {
    const setError = jest.fn()
    renderPussies({ setError })

    savePickup("anna")

    expect(setEventField).not.toHaveBeenCalled()
    expect(setError).toHaveBeenCalledWith(expect.stringContaining("anna"))
  })

  it("records when and by whom a new row was added", () => {
    renderPussies()

    savePickup(" dora ")

    expect(setEventField).toHaveBeenCalledWith("e1", ["airpussies", "pussies", "dora"], {
      state: "yep",
      sex: "none",
      travel: "",
      accommodation: "",
      comment: "",
      added_at: serverTimestamp(),
      added_by: "u1",
    })
  })

  it("keeps when and by whom a row was added when it's edited", () => {
    const added = { added_at: "2026-12-01", added_by: "u2" }
    renderPussies({
      evnt: { id: "e1", teams: { airpussies: { ...team, pussies: { anna: { ...team.pussies.anna, ...added } } } } },
    })

    const annaRow = screen.getByDisplayValue("anna").closest(".field")
    fireEvent.change(annaRow.querySelector('input[name="travel"]'), { target: { name: "travel", value: "Bus" } })
    fireEvent.click(within(annaRow).getByRole("button", { name: "Speichern" }))

    expect(setEventField).toHaveBeenCalledWith(
      "e1",
      ["airpussies", "pussies", "anna"],
      expect.objectContaining({ travel: "Bus", ...added })
    )
  })

  it("offers delete only on saved rows, not on the forms that add one", () => {
    renderPussies({ current_user: { uid: "u2", displayName: "newguy", teams: [] } })

    const deleteButtons = screen.getAllByRole("button", { name: /^Löschen/ })
    expect(deleteButtons.map(b => b.getAttribute("aria-label"))).toEqual([
      "Löschen anna",
      "Löschen bob",
      "Löschen carla",
    ])
  })

  it("empties the pickup form after adding a pickup", async () => {
    setEventField.mockResolvedValue()
    renderPussies()

    savePickup("dora")

    await waitFor(() => {
      const nameInputs = screen.getAllByPlaceholderText("name")
      expect(nameInputs[nameInputs.length - 1]).toHaveValue("")
    })
  })

  it("doesn't save a pickup without a name", () => {
    const setError = jest.fn()
    renderPussies({ setError })

    savePickup("  ")

    expect(setEventField).not.toHaveBeenCalled()
    expect(setError).toHaveBeenCalled()
  })

  it("renders the roster sorted by state (yep first) and by name", () => {
    const { container } = renderPussies()
    const stateSelects = Array.from(
      container.querySelectorAll('select[name="state"]')
    ).slice(0, 3)
    expect(stateSelects.map(r => r.value)).toEqual(["yep", "maybe", "nope"])
  })

  it("does not offer the current user when she is already enlisted", () => {
    const { container } = renderPussies({
      current_user: { displayName: "anna", teams: ["airpussies"] },
    })
    expect(container).not.toHaveTextContent(/du bist noch nicht dabei/)
  })

  it("offers a row for the current user when she is not enlisted yet", () => {
    const { container } = renderPussies({
      current_user: { displayName: "newguy", teams: ["airpussies"] },
    })
    expect(container).toHaveTextContent(/du bist noch nicht dabei/)
    expect(screen.getByDisplayValue("newguy")).toBeInTheDocument()
  })

  it("offers an editable pickup row at the end", () => {
    renderPussies()
    const nameInputs = screen.getAllByDisplayValue("anna").length
    expect(nameInputs).toBe(1)
    const inputs = screen.getAllByPlaceholderText("name")
    const pickupRow = inputs[inputs.length - 1]
    expect(pickupRow).not.toBeDisabled()
    expect(pickupRow).toHaveValue("")
  })

  it("saves an edited row via the update event document call", async () => {
    setEventField.mockResolvedValue()
    renderPussies()

    // find anna's row (the first one, sorted "yep" first) via its name input
    const annaField = screen.getByDisplayValue("anna").closest(".field")
    fireEvent.change(annaField.querySelector('input[name="travel"]'), {
      target: { name: "travel", value: "With a bus" },
    })
    const saveButton = annaField.querySelector('button[aria-label="Speichern"]')
    expect(saveButton).not.toHaveAttribute("hidden")
    fireEvent.click(saveButton)

    await waitFor(() => expect(setEventField).toHaveBeenCalled())
    expect(setEventField).toHaveBeenCalledWith(
      "e1",
      ["airpussies", "pussies", "anna"],
      { ...team.pussies.anna, travel: "With a bus", accommodation: "" }
    )
  })

  it("deletes a row after confirmation", async () => {
    setEventField.mockResolvedValue()
    window.confirm = jest.fn(() => true)
    renderPussies()

    const annaField = screen.getByDisplayValue("anna").closest(".field")
    fireEvent.click(
      annaField.querySelector('button[aria-label="Löschen anna"]')
    )

    await waitFor(() => expect(setEventField).toHaveBeenCalled())
    expect(setEventField).toHaveBeenCalledWith(
      "e1",
      ["airpussies", "pussies", "anna"],
      deleteField()
    )
  })

  it("points to the Pussiegeheimnis when the rules deny a save", async () => {
    const setDetail = jest.fn()
    setEventField.mockRejectedValue({ code: "permission-denied", message: "Missing or insufficient permissions." })
    renderPussies({ setDetail })

    savePickup("dora")

    await waitFor(() => expect(setDetail).toHaveBeenCalledWith(expect.stringContaining("Pussiegeheimnis")))
  })

  it("shows an error when deleting fails", async () => {
    const setError = jest.fn()
    const setDetail = jest.fn()
    setEventField.mockRejectedValue({
      code: "unavailable",
      message: "Network down.",
    })
    window.confirm = jest.fn(() => true)
    renderPussies({ setError, setDetail })

    const annaField = screen.getByDisplayValue("anna").closest(".field")
    fireEvent.click(
      annaField.querySelector('button[aria-label="Löschen anna"]')
    )

    await waitFor(() =>
      expect(setError).toHaveBeenCalledWith(
        "Operation fehlgeschlagen. (unavailable)"
      )
    )
    expect(setDetail).toHaveBeenCalledWith("Network down.")
  })
})
