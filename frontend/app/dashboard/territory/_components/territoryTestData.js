// Fixtures for territory/page.test.jsx: one company with two HQs, three areas and a small team.

export const SUMMARY = {
  branches: 2,
  areas: 3,
  areasByType: { LOCAL: 2, DAY_TRIP: 1, OVERNIGHT: 0 },
  areasWithoutPeople: 1,
  clientsPlaced: 30,
  clients: 40,
};
export const BRANCHES = [
  {
    id: 1, name: "Pune", state: "MH", areaCount: 2, peopleCount: 1, clientCount: 30,
  },
  {
    id: 2, name: "Nashik", state: null, areaCount: 1, peopleCount: 0, clientCount: 0,
  },
];
export const TEAM = [
  {
    id: 1, name: "Asha", roleCode: "ADMIN", isActive: true,
  },
  {
    id: 3, name: "Ravi Kumar", roleCode: "EMPLOYEE", isActive: true,
  },
  {
    id: 4, name: "Kiran Joshi", roleCode: "EMPLOYEE", isActive: false,
  },
];
export const AREAS = {
  1: [{
    id: 7,
    name: "Kothrud",
    branchId: 1,
    areaType: "LOCAL",
    distanceKm: 5,
    clientCount: 30,
    isActive: true,
    people: [{ id: 3, name: "Ravi Kumar" }],
  }],
  2: [{
    id: 8,
    name: "Sinnar",
    branchId: 2,
    areaType: "DAY_TRIP",
    distanceKm: 30,
    clientCount: 0,
    isActive: true,
    people: [],
  }],
};
