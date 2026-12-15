import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { navigate } from "gatsby"
import { signOut } from "firebase/auth"
import { UserContext } from "../context/UserProvider"
import Navbar from "./navbar"

jest.mock("../../static/disc.png", () => "disc.png")
jest.mock("../lib/firebase", () => ({ auth: {}, db: {}, default: {} }))
jest.mock("firebase/auth", () => ({ signOut: jest.fn(() => Promise.resolve()) }))

const renderNavbar = value =>
  render(
    <UserContext.Provider value={value}>
      <Navbar />
    </UserContext.Provider>
  )

describe("Navbar", () => {
  // the server-rendered HTML of every page is built in this state
  it("shows Login, not Profil/Logout, while the sign-in state is still loading", () => {
    renderNavbar({ user: null, isLoading: true })

    expect(screen.getByRole("link", { name: "Login" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Profil" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Logout" })).not.toBeInTheDocument()
  })

  it("logs a signed-in user out and goes home", async () => {
    renderNavbar({ user: { uid: "u1" }, isLoading: false })

    fireEvent.click(screen.getByRole("link", { name: "Logout" }))

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/"))
    expect(signOut).toHaveBeenCalled()
  })
})
