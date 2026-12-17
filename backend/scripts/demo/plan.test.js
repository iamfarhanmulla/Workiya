const { buildDemoPlan, summarize, describePlan } = require("./plan");
const { INDUSTRY_TEMPLATES } = require("../../src/constants/industryTemplates");
const { checkValues } = require("../../src/services/customFields.service");
const { MIN_PER_REP, MAX_PER_REP } = require("./clients");

const TODAY = "2026-12-17";

function planFor(companyId, industry, overrides = {}) {
  return buildDemoPlan({
    companyId,
    companyKey: "Acme Pharma",
    industry,
    features: { categories: true },
    today: TODAY,
    nowMinutes: 13 * 60,
    taken: { usernames: new Set(), emails: new Set() },
    ...overrides,
  });
}

// The template's fields as stored definitions; client type ids are the type's position + 1.
function definitionsOf(template) {
  const typeId = (code) => template.clientTypes.findIndex((t) => t.code === code) + 1;
  return template.fields.map((f) => ({
    field_key: f.key,
    label: f.label,
    data_type: f.type,
    is_required: Boolean(f.required),
    options_json: f.options ?? null,
    client_type_ids: f.types.map(typeId),
  }));
}

describe("buildDemoPlan team", () => {
  it("builds 1-2 managers and 4-6 reps in a tree with the template's designations", () => {
    // Arrange
    const template = INDUSTRY_TEMPLATES.PHARMA;
    const managerTitles = template.designations.filter(([, r]) => r === "MANAGER").map(([n]) => n);
    const repTitles = template.designations.filter(([, r]) => r === "EMPLOYEE").map(([n]) => n);

    // Act
    const plans = [1, 2, 3, 4, 5].map((id) => planFor(id, "PHARMA"));

    // Assert
    plans.forEach((plan) => {
      expect(plan.managers.length).toBeGreaterThanOrEqual(1);
      expect(plan.managers.length).toBeLessThanOrEqual(2);
      expect(plan.reps.length).toBeGreaterThanOrEqual(4);
      expect(plan.reps.length).toBeLessThanOrEqual(6);
      expect(plan.managers[0].managerKey).toBeNull();
      plan.managers.slice(1).forEach((m) => expect(m.managerKey).toBe("m0"));
      const managerKeys = plan.managers.map((m) => m.key);
      plan.reps.forEach((rep) => expect(managerKeys).toContain(rep.managerKey));
      plan.managers.forEach((m) => expect(managerTitles).toContain(m.designation));
      plan.reps.forEach((rep) => expect(repTitles).toContain(rep.designation));
      expect(plan.reps[0].profile).toBe("strong");
      expect(plan.reps[plan.reps.length - 1].profile).toBe("weak");
    });
  });

  it("uses different names per company and the same names on every run", () => {
    // Act
    const first = planFor(1, "PHARMA");
    const second = planFor(2, "PHARMA");

    // Assert
    expect(first.reps.map((r) => r.username)).not.toEqual(second.reps.map((r) => r.username));
    expect(planFor(1, "PHARMA").reps).toEqual(first.reps);
    expect(planFor(1, "PHARMA").clients).toEqual(first.clients);
  });

  it("keeps usernames and emails unique in any case, also against existing people", () => {
    // Arrange
    const plain = planFor(3, "PHARMA");
    const taken = {
      usernames: new Set([plain.reps[0].username]),
      emails: new Set([plain.managers[0].email]),
    };

    // Act
    const plan = planFor(3, "PHARMA", { taken });

    // Assert
    const people = [...plan.managers, ...plan.reps, ...plan.invites];
    const usernames = people.map((p) => p.username.toLowerCase());
    const emails = people.map((p) => p.email.toLowerCase());
    expect(new Set(usernames).size).toBe(people.length);
    expect(new Set(emails).size).toBe(people.length);
    expect(plan.reps[0].username).toBe(`${plain.reps[0].username}2`);
    expect(plan.managers[0].email).not.toBe(plain.managers[0].email);
    emails.forEach((email) => expect(email).toMatch(/@acme-pharma\.example$/));
  });

  it("adds two invites, one with a working link and one expired", () => {
    // Act
    const { invites } = planFor(1, "FIELD_SERVICE");

    // Assert
    expect(invites).toHaveLength(2);
    expect(invites[0].linkHours).toBeGreaterThan(0);
    expect(invites[1].linkHours).toBeLessThan(0);
    invites.forEach((invite) => expect(invite.username).toBe(invite.email));
  });
});

describe("buildDemoPlan clients", () => {
  it.each(["PHARMA", "FIELD_SERVICE", "FMCG", "FINANCE"])(
    "uses only %s client types, categories and valid custom field values",
    (industry) => {
      // Arrange
      const template = INDUSTRY_TEMPLATES[industry];
      const definitions = definitionsOf(template);

      // Act
      const { clients } = planFor(2, industry);

      // Assert
      clients.forEach((client) => {
        const typeIndex = template.clientTypes.findIndex((t) => t.code === client.typeCode);
        expect(typeIndex).toBeGreaterThanOrEqual(0);
        const categories = template.clientTypes[typeIndex].categories.map(([name]) => name);
        if (categories.length > 0) expect(categories).toContain(client.categoryName);
        else expect(client.categoryName).toBeNull();
        expect(client.visitsPerMonth).toBeGreaterThanOrEqual(1);
        const check = checkValues(definitions, client.extraFields ?? {}, {
          clientTypeId: typeIndex + 1,
        });
        expect(check).toEqual(expect.objectContaining({ ok: true }));
      });
    },
  );

  it("makes the first client type the most common one (doctors for pharma)", () => {
    // Act
    const summary = summarize(planFor(1, "PHARMA"), TODAY);

    // Assert
    const { DOCTOR, CHEMIST, STOCKIST } = summary.clientsByType;
    expect(DOCTOR).toBeGreaterThan(CHEMIST);
    expect(DOCTOR).toBeGreaterThan(STOCKIST ?? 0);
  });

  it("leaves categories out when the company has them switched off", () => {
    // Act
    const { clients } = planFor(1, "PHARMA", { features: { categories: false } });

    // Assert
    clients.forEach((c) => {
      expect(c.categoryName).toBeNull();
      expect(c.assignmentVisits).toBe(c.visitsPerMonth);
    });
  });

  it("falls back to generic, untyped clients for an unknown or general industry", () => {
    // Act
    const plan = planFor(4, null);

    // Assert
    expect(plan.industry).toBe("GENERAL");
    plan.clients.forEach((c) => {
      expect(c.typeCode).toBeNull();
      expect(c.extraFields).toBeNull();
      expect(c.name).not.toMatch(/^Dr\./);
    });
    plan.reps.forEach((rep) => expect(rep.designation).toBeNull());
  });

  it("gives every rep 30-110 clients (about 110-140 visits a month) with unique names", () => {
    // Act
    const plan = planFor(5, "FIELD_SERVICE");

    // Assert
    plan.reps.forEach((rep) => {
      const mine = plan.clients.filter((c) => c.repKey === rep.key).length;
      expect(mine).toBeGreaterThanOrEqual(MIN_PER_REP);
      expect(mine).toBeLessThanOrEqual(MAX_PER_REP);
      const visits = plan.clients.filter((c) => c.repKey === rep.key)
        .reduce((sum, c) => sum + c.visitsPerMonth, 0);
      expect(visits).toBeGreaterThanOrEqual(110);
    });
    expect(new Set(plan.clients.map((c) => c.name)).size).toBe(plan.clients.length);
  });
});

describe("summarize and describePlan", () => {
  it("counts the plan by type, status, today and review", () => {
    // Arrange
    const plan = planFor(1, "PHARMA");

    // Act
    const summary = summarize(plan, TODAY);
    const text = describePlan(summary);

    // Assert
    expect(summary.visits).toBe(plan.visits.length);
    const byStatus = Object.values(summary.visitsByStatus).reduce((a, b) => a + b, 0);
    expect(byStatus).toBe(plan.visits.length);
    expect(summary.reports.Approved).toBeGreaterThan(summary.reports.Rejected ?? 0);
    expect(text).toContain(`clients ${plan.clients.length}`);
    expect(text).toContain("DOCTOR");
  });
});
