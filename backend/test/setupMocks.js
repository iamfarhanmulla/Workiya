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

// Client change rules: no company saved any, so the defaults apply. The requireDirectClientEdit
// middleware on /accounts reads them for Managers; without the mock it would take a queued
// mockDb answer meant for the route under test. The repository is covered by integration
// tests.
jest.mock("../src/repositories/clientChangeRules.repository", () => ({
  findRules: jest.fn(async () => null),
  saveRules: jest.fn(async () => {}),
}));
