// Ready-made setups a company can pick (Settings → Industry & features, or when a company
// starts). A template only fills in general building blocks: labels, client types with their
// fields and categories, designations and which optional features are on. Applying one adds
// what is missing and never deletes, so an admin's own changes survive.
//
// designations: [name, access] top to bottom. categories: [name, visits a month, colour].
// fields: custom fields on clients; `types` lists the client type codes they belong to.

const SPECIALITIES = [
  "General Physician", "Gynaecologist", "Paediatrician", "Orthopaedic", "Cardiologist",
  "Dermatologist", "ENT", "Ophthalmologist", "Neurologist", "Psychiatrist", "Diabetologist",
  "Pulmonologist", "Gastroenterologist", "Nephrologist", "Urologist", "Oncologist",
  "General Surgeon", "Dentist", "Physiotherapist", "Ayurvedic", "Homeopathic",
  "Consulting Physician", "Radiologist", "Other",
];

const PHARMA = {
  label: "Pharma",
  description: "Medical reps visiting doctors and chemists",
  icon: "medication",
  features: { territory: true, teamLevels: true, categories: true },
  terms: {
    "account.singular": "Client",
    "account.plural": "Clients",
    "branch.singular": "HQ",
    "branch.plural": "HQs",
    "area.singular": "Area",
    "area.plural": "Areas",
    "dailyReport.singular": "DCR",
    "dailyReport.plural": "DCRs",
    "tourProgram.singular": "Tour program",
    "tourProgram.plural": "Tour programs",
  },
  designations: [
    ["Sr. RSM", "MANAGER"], ["RSM", "MANAGER"], ["Sr. ASM", "MANAGER"], ["ASM", "MANAGER"],
    ["TBE", "EMPLOYEE"], ["TBM", "EMPLOYEE"],
  ],
  clientTypes: [
    {
      code: "DOCTOR",
      singular: "Doctor",
      plural: "Doctors",
      icon: "stethoscope",
      categories: [
        ["VIP", 3, "purple"], ["Super Core", 3, "amber"], ["Core", 2, "amber"],
        ["A", 2, "indigo"], ["B", 1, "teal"], ["C", 1, null],
      ],
    },
    {
      code: "CHEMIST",
      singular: "Chemist",
      plural: "Chemists",
      icon: "local_pharmacy",
      categories: [["A", 2, "indigo"], ["B", 1, "teal"], ["C", 1, null]],
    },
    {
      code: "STOCKIST",
      singular: "Stockist",
      plural: "Stockists",
      icon: "warehouse",
      categories: [["A", 1, "indigo"], ["B", 1, "teal"]],
    },
  ],
  fields: [
    {
      key: "speciality",
      label: "Speciality",
      type: "SELECT",
      required: true,
      options: SPECIALITIES,
      types: ["DOCTOR"],
    },
    {
      key: "qualification", label: "Qualification", type: "TEXT", types: ["DOCTOR"],
    },
    {
      key: "hospital", label: "Hospital / clinic", type: "TEXT", types: ["DOCTOR"],
    },
    {
      key: "date_of_birth", label: "Date of birth", type: "DAY_MONTH", types: ["DOCTOR"],
    },
    {
      key: "anniversary", label: "Anniversary", type: "DAY_MONTH", types: ["DOCTOR"],
    },
    {
      key: "drug_licence_no",
      label: "Drug licence no.",
      type: "TEXT",
      types: ["CHEMIST", "STOCKIST"],
    },
    {
      key: "gst_no", label: "GST number", type: "TEXT", types: ["CHEMIST", "STOCKIST"],
    },
    {
      key: "owner_name", label: "Owner name", type: "TEXT", types: ["CHEMIST", "STOCKIST"],
    },
  ],
};

const FMCG = {
  label: "FMCG / Distribution",
  description: "Sales reps visiting shops and distributors",
  icon: "storefront",
  features: { territory: true, teamLevels: true, categories: true },
  terms: {
    "account.singular": "Outlet",
    "account.plural": "Outlets",
    "branch.singular": "Depot",
    "branch.plural": "Depots",
    "area.singular": "Beat",
    "area.plural": "Beats",
  },
  designations: [
    ["RSM", "MANAGER"], ["ASM", "MANAGER"], ["SO", "MANAGER"], ["Sales Rep", "EMPLOYEE"],
  ],
  clientTypes: [
    {
      code: "RETAILER",
      singular: "Retailer",
      plural: "Retailers",
      icon: "storefront",
      categories: [["Gold", 4, "amber"], ["Silver", 2, "indigo"], ["Bronze", 1, "teal"]],
    },
    {
      code: "WHOLESALER",
      singular: "Wholesaler",
      plural: "Wholesalers",
      icon: "inventory_2",
      categories: [["A", 2, "indigo"], ["B", 1, "teal"]],
    },
    {
      code: "DISTRIBUTOR",
      singular: "Distributor",
      plural: "Distributors",
      icon: "local_shipping",
      categories: [],
    },
  ],
  fields: [
    {
      key: "shop_size",
      label: "Shop size",
      type: "SELECT",
      options: ["Small", "Medium", "Large"],
      types: ["RETAILER"],
    },
    {
      key: "owner_name",
      label: "Owner name",
      type: "TEXT",
      types: ["RETAILER", "WHOLESALER", "DISTRIBUTOR"],
    },
    {
      key: "gst_no",
      label: "GST number",
      type: "TEXT",
      types: ["RETAILER", "WHOLESALER", "DISTRIBUTOR"],
    },
    {
      key: "credit_limit",
      label: "Credit limit",
      type: "NUMBER",
      types: ["WHOLESALER", "DISTRIBUTOR"],
    },
  ],
};

const FIELD_SERVICE = {
  label: "Field service",
  description: "Technicians at customer sites (AC, solar, repairs)",
  icon: "build",
  features: { territory: true, teamLevels: true, categories: true },
  terms: {
    "account.singular": "Customer",
    "account.plural": "Customers",
    "branch.singular": "Branch",
    "branch.plural": "Branches",
    "area.singular": "Zone",
    "area.plural": "Zones",
    "rep.singular": "Technician",
    "rep.plural": "Technicians",
  },
  designations: [
    ["Service Manager", "MANAGER"], ["Supervisor", "MANAGER"], ["Technician", "EMPLOYEE"],
  ],
  clientTypes: [
    {
      code: "CUSTOMER",
      singular: "Customer",
      plural: "Customers",
      icon: "home_repair_service",
      categories: [["AMC", 1, "indigo"], ["Non-AMC", null, null]],
    },
    {
      code: "SITE",
      singular: "Site",
      plural: "Sites",
      icon: "location_city",
      categories: [],
    },
  ],
  fields: [
    {
      key: "equipment", label: "Equipment", type: "TEXT", types: ["CUSTOMER", "SITE"],
    },
    {
      key: "warranty_end", label: "Warranty ends", type: "DATE", types: ["CUSTOMER", "SITE"],
    },
  ],
};

const FINANCE = {
  label: "Insurance / Finance",
  description: "Advisors meeting customers and agents",
  icon: "account_balance",
  features: { territory: true, teamLevels: true, categories: true },
  terms: {
    "account.singular": "Customer",
    "account.plural": "Customers",
    "branch.singular": "Branch",
    "branch.plural": "Branches",
    "area.singular": "Locality",
    "area.plural": "Localities",
    "rep.singular": "Advisor",
    "rep.plural": "Advisors",
  },
  designations: [
    ["Branch Manager", "MANAGER"], ["Team Leader", "MANAGER"], ["Advisor", "EMPLOYEE"],
  ],
  clientTypes: [
    {
      code: "CUSTOMER",
      singular: "Customer",
      plural: "Customers",
      icon: "person",
      categories: [["Hot", 4, "purple"], ["Warm", 2, "amber"], ["Cold", 1, "teal"]],
    },
    {
      code: "PARTNER",
      singular: "Partner",
      plural: "Partners",
      icon: "handshake",
      categories: [],
    },
  ],
  fields: [
    {
      key: "policy_no", label: "Policy no.", type: "TEXT", types: ["CUSTOMER"],
    },
    {
      key: "renewal_date", label: "Renewal date", type: "DATE", types: ["CUSTOMER"],
    },
    {
      key: "date_of_birth", label: "Date of birth", type: "DAY_MONTH", types: ["CUSTOMER"],
    },
  ],
};

const GENERAL = {
  label: "Other / General",
  description: "Start simple: one kind of client, no territory",
  icon: "work",
  features: { territory: false, teamLevels: false, categories: false },
  terms: {},
  designations: [],
  clientTypes: [],
  fields: [],
};

const INDUSTRY_TEMPLATES = Object.freeze({
  PHARMA, FMCG, FIELD_SERVICE, FINANCE, GENERAL,
});

const INDUSTRIES = Object.freeze(Object.keys(INDUSTRY_TEMPLATES));

module.exports = { INDUSTRY_TEMPLATES, INDUSTRIES };
