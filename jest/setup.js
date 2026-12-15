import "@testing-library/jest-dom"

// debug output doesn't belong in shipped code (it has leaked tokens and
// profiles before): fail any test whose code calls console.log
let log
beforeEach(() => {
  log = jest.spyOn(console, "log")
})
afterEach(() => {
  expect(log).not.toHaveBeenCalled()
  log.mockRestore()
})

// Prevent the real firebase SDK (node build requires fetch/undici) from
// loading. Test files can override with a local jest.mock(...).
jest.mock("firebase/auth", () => ({
  onAuthStateChanged: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}))

jest.mock("firebase/firestore", () => {
  const { create } = require("./firestore-mock")
  return create()
})
