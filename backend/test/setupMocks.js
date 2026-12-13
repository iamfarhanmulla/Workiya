// Unit tests: no company has changed its Role access, so every Manager and Employee gets the
// default access (the rules the app had before Role access). The loadAccess middleware reads
// this on every request; without the mock it would take a queued mockDb answer meant for the
// route under test. permission.repository's own tests use jest.requireActual.
jest.mock("../src/repositories/permission.repository", () => ({
  listForRole: jest.fn(async () => []),
  listForCompany: jest.fn(async () => []),
  saveRows: jest.fn(async () => {}),
  resetRole: jest.fn(async () => {}),
  resetModules: jest.fn(async () => {}),
}));
