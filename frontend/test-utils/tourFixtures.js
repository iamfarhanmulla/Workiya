// Sample API answers for the tour program (monthly plan) tests, in the SPEC shapes.
// January 2027 starts on a Friday; Sundays are week offs; "today" is 13 Jan.
import { addDays } from "@/lib/tourPrograms";

export const FIELD = {
  id: 1,
  code: "FIELD",
  name: "Field work",
  icon: "route",
  countsAs: "PRESENT",
  visitsExpected: true,
};
export const MEETING = {
  id: 2,
  code: "MEETING",
  name: "Meeting",
  icon: "groups",
  countsAs: "PRESENT",
  visitsExpected: false,
};
export const HOLIDAY = {
  id: 6,
  code: "HOLIDAY",
  name: "Holiday",
  icon: "event_available",
  countsAs: "HOLIDAY",
  visitsExpected: false,
};
export const DAY_TYPES = [FIELD, MEETING, HOLIDAY];

export const SANJAY = {
  id: 9, name: "Sanjay Patil", designation: "ASM", branch: "Bengaluru", phone: null,
};
export const NANDINI = {
  id: 50, name: "Nandini Desai", designation: "TBE", branch: "Bengaluru", phone: null,
};

export const AREA_J = { id: 11, name: "Jayanagar" };
export const AREA_B = { id: 12, name: "Basavanagudi" };

export const client = (id, name, extra = {}) => ({
  id, name, typeName: "Client", category: "A", areaId: 11, areaName: "Jayanagar", ...extra,
});

const blank = (date, today) => {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return {
    date,
    dow,
    weekOff: dow === 0,
    past: date < today,
    today: date === today,
    planned: false,
    dayType: null,
    areas: [],
    clients: [],
    visits: 0,
    joint: null,
    note: null,
    warnings: [],
    comments: [],
    changeRequest: null,
    done: null,
    teamJoint: [],
  };
};

// Every date of January 2027, with `overrides` by date merged in.
export function januaryDays(overrides = {}, today = "2027-01-13") {
  return Array.from({ length: 31 }, (_, i) => {
    const date = addDays("2027-01-01", i);
    return { ...blank(date, today), ...(overrides[date] || {}) };
  });
}

export const fieldDay = (clients, areas = [AREA_J], extra = {}) => ({
  planned: true, dayType: FIELD, areas, clients, visits: clients.length, ...extra,
});

export const TOTALS = {
  workingDays: 26,
  plannedDays: 2,
  fieldDays: 1,
  plannedVisits: 2,
  holidays: 0,
  weekOffs: 5,
  warningCount: 1,
  lastMonthVisits: 198,
};

export const COVERAGE = {
  pct: 50,
  counted: 2,
  needed: 4,
  planned: 2,
  groups: [{
    clientType: { code: "CLI", singular: "Client", plural: "Clients" },
    counted: 2,
    needed: 4,
    categories: [{
      id: 1, name: "A", clients: 2, visitsEach: 2, counted: 2, needed: 4,
    }],
  }],
  short: [{
    account: client(1, "Ramesh Iyer"), planned: 1, needed: 2, dates: ["2027-01-14"],
  }],
};

export function program(extra = {}, overrides = {}) {
  return {
    id: 7,
    month: "2027-01",
    status: "DRAFT",
    user: NANDINI,
    reviewer: SANJAY,
    deadline: "2026-12-25",
    daysLeft: 8,
    submittedAt: null,
    sentLate: false,
    reviewOpenedAt: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: null,
    totals: TOTALS,
    coverage: COVERAGE,
    warnings: [{
      code: "DAY_TOO_FEW", date: "2027-01-14", text: "2 visits planned, fewer than 8 a day",
    }],
    days: januaryDays({
      "2027-01-14": fieldDay([client(1, "Ramesh Iyer"), client(2, "Kavya Rao")], [AREA_J], {
        warnings: [{
          code: "DAY_TOO_FEW", date: "2027-01-14", text: "2 visits planned, fewer than 8 a day",
        }],
      }),
      "2027-01-15": { planned: true, dayType: MEETING, note: "Cycle meeting" },
      ...overrides,
    }),
    canEdit: true,
    canSend: true,
    canWithdraw: false,
    canReview: false,
    canRequestChange: false,
    canEditApprovedFreely: false,
    ...extra,
  };
}

export const RULES = {
  approvalRequired: true,
  sendByDay: 25,
  changeMode: "WITH_APPROVAL",
  createPlannedVisits: true,
  jointOnManagerPlan: true,
  autoFillMaxAreas: 2,
  maxVisitsPerDay: 12,
  minVisitsPerDay: 8,
  minFieldDays: 18,
  minCoveragePct: 90,
  topCategoryIds: [],
  flagOffPlan: true,
  farAreaKm: 15,
  activityTypeId: null,
};

export const CLIENTS = {
  areas: [
    {
      ...AREA_J, clients: 3, toPlan: 2, latitude: 12.93, longitude: 77.58,
    },
    {
      ...AREA_B, clients: 1, toPlan: 1, latitude: 12.94, longitude: 77.57,
    },
  ],
  clients: [
    {
      ...client(1, "Ramesh Iyer"),
      typeCode: "CLI",
      categoryColor: "#c00",
      needed: 2,
      plannedDates: ["2027-01-14"],
    },
    {
      ...client(2, "Kavya Rao"),
      typeCode: "CLI",
      categoryColor: null,
      needed: 1,
      plannedDates: ["2027-01-14"],
    },
    {
      ...client(3, "Girish Gowda"),
      typeCode: "CLI",
      categoryColor: null,
      needed: 1,
      plannedDates: [],
    },
    {
      ...client(4, "Vasavi Stores", { areaId: 12, areaName: "Basavanagudi", category: "B" }),
      typeCode: "CLI",
      categoryColor: null,
      needed: 1,
      plannedDates: [],
    },
  ],
};

export function mine(programExtra = {}, overrides = {}, extra = {}) {
  return {
    program: program(programExtra, overrides),
    rules: RULES,
    dayTypes: DAY_TYPES,
    jointOptions: [SANJAY],
    changeRequests: [],
    history: [{
      event: "CREATED", at: "2026-12-14T14:00:00Z", by: NANDINI, note: null, date: null,
    }],
    ...extra,
  };
}
