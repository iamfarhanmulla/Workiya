// Sample API answers for the employee's daily report and attendance tests (SPEC shapes).
/* global jest */

export const FIELD = {
  id: 1,
  code: "FIELD",
  name: "Field work",
  icon: "route",
  countsAs: "PRESENT",
  visitsExpected: true,
  locationNeeded: true,
  shownToReps: true,
  sortOrder: 1,
};
export const MEETING = {
  ...FIELD,
  id: 2,
  code: "MEETING",
  name: "Meeting",
  icon: "groups",
  visitsExpected: false,
  sortOrder: 2,
};
export const LEAVE = {
  ...FIELD,
  id: 5,
  code: "LEAVE",
  name: "Leave",
  icon: "beach_access",
  countsAs: "LEAVE",
  visitsExpected: false,
  locationNeeded: false,
  sortOrder: 5,
};

export const RULES = {
  weekOff: [0],
  lateAfter: "10:30",
  fullDayMinutes: 420,
  halfDayMinutes: 240,
  sendWithinDays: 2,
  editAfterSend: true,
  finishYesterdayFirst: true,
  locationRequired: true,
  farVisitMeters: 500,
  kmAuto: true,
  reviewer: "DIRECT_MANAGER",
};

export const PERSON = {
  id: 9, name: "Sanjay Patil", designation: "ASM", branch: "Thane", phone: null,
};

const VISITS = {
  done: 7,
  planned: 9,
  plannedDone: 5,
  extra: 2,
  missed: 0,
  byType: [
    {
      code: "DOC", singular: "Doctor", plural: "Doctors", count: 4,
    },
    {
      code: "CHEM", singular: "Chemist", plural: "Chemists", count: 1,
    },
  ],
};

export function workDay(extra = {}) {
  return {
    id: 41,
    date: "2026-12-17",
    status: "IN_PROGRESS",
    user: { ...PERSON, id: 7, name: "Priya Deshmukh" },
    dayType: FIELD,
    travelMode: { id: 1, name: "Bike" },
    startedAt: "2026-12-17T03:42:00Z",
    start: {
      latitude: 19.2, longitude: 72.9, accuracyM: 12, address: "Ghodbunder Road",
    },
    endedAt: null,
    end: null,
    autoClosed: false,
    workedMinutes: null,
    late: false,
    kmAuto: 18.4,
    kmReported: null,
    km: 18.4,
    kmEdited: false,
    stay: null,
    highlight: null,
    meetingNote: null,
    leaveReason: null,
    areas: [{ id: 3, name: "Kalyan West" }],
    companions: [],
    visits: VISITS,
    flags: [],
    submittedAt: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: null,
    locked: false,
    canEdit: false,
    canSend: true,
    canReview: false,
    ...extra,
  };
}

export function todayAnswer(extra = {}) {
  return {
    date: "2026-12-17",
    rules: RULES,
    dayTypes: [FIELD, MEETING, LEAVE],
    travelModes: [{ id: 1, name: "Bike" }, { id: 2, name: "Car" }],
    day: null,
    pending: [],
    plan: {
      planned: 9,
      byType: [{ code: "DOC", plural: "Doctors", count: 6 }],
      areas: ["Kalyan West"],
    },
    kmSoFar: 0,
    ...extra,
  };
}

// Fakes navigator.geolocation: answers with a position, or an error code when given one.
export function mockGeolocation(errorCode = null) {
  const getCurrentPosition = jest.fn((ok, fail) => (errorCode
    ? fail({ code: errorCode })
    : ok({ coords: { latitude: 19.2, longitude: 72.9, accuracy: 12.4 } })));
  Object.defineProperty(global.navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}
