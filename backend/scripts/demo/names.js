// Name pools for the demo data. Client names are keyed by the industry template's client type
// code (`INDUSTRY:CODE` first, then `CODE`, then a generic pattern), so a new industry or type
// still gets sensible names without any change here.

const FIRST_NAMES = [
  "Aarav", "Priya", "Rohit", "Sneha", "Vikram", "Neha", "Arjun", "Kavya", "Siddharth", "Ananya",
  "Rahul", "Pooja", "Karan", "Meera", "Aditya", "Ishita", "Nikhil", "Riya", "Varun", "Divya",
  "Manish", "Shruti", "Amit", "Tanvi", "Harsh", "Nandini", "Yash", "Aditi", "Sameer", "Farah",
  "Imran", "Zoya", "Joseph", "Maria", "Gurpreet", "Simran", "Rakesh", "Swati", "Suresh", "Lata",
];

const LAST_NAMES = [
  "Shah", "Nair", "Verma", "Kulkarni", "Patil", "Joshi", "Mehta", "Rao", "Khan", "Desai",
  "Iyer", "Kapoor", "Gupta", "Menon", "Sheikh", "Jain", "Bhatia", "Pillai", "Dsouza", "Reddy",
  "Sinha", "Chavan", "Pawar", "Deshmukh", "Banerjee", "Mukherjee", "Agarwal", "Malhotra",
  "Saxena", "Trivedi", "Bose", "Naidu", "Gill", "Fernandes", "Kamat", "More",
];

// Branch cities with a centre point and the areas (localities) used when the company has no
// territory of its own yet.
const CITIES = [
  {
    city: "Pune",
    state: "Maharashtra",
    latitude: 18.5204,
    longitude: 73.8567,
    areas: ["Kothrud", "Baner", "Hadapsar", "Aundh"],
  },
  {
    city: "Mumbai",
    state: "Maharashtra",
    latitude: 19.076,
    longitude: 72.8777,
    areas: ["Andheri", "Dadar", "Borivali", "Chembur"],
  },
  {
    city: "Nashik",
    state: "Maharashtra",
    latitude: 19.9975,
    longitude: 73.7898,
    areas: ["College Road", "Panchavati", "Satpur", "Indira Nagar"],
  },
  {
    city: "Nagpur",
    state: "Maharashtra",
    latitude: 21.1458,
    longitude: 79.0882,
    areas: ["Dharampeth", "Sadar", "Manish Nagar", "Wardhaman Nagar"],
  },
  {
    city: "Bengaluru",
    state: "Karnataka",
    latitude: 12.9716,
    longitude: 77.5946,
    areas: ["Jayanagar", "Indiranagar", "Whitefield", "Malleshwaram"],
  },
  {
    city: "Hyderabad",
    state: "Telangana",
    latitude: 17.385,
    longitude: 78.4867,
    areas: ["Banjara Hills", "Kukatpally", "Secunderabad", "Madhapur"],
  },
  {
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0225,
    longitude: 72.5714,
    areas: ["Navrangpura", "Satellite", "Maninagar", "Bopal"],
  },
  {
    city: "Kolhapur",
    state: "Maharashtra",
    latitude: 16.705,
    longitude: 74.2433,
    areas: ["Rajarampuri", "Shahupuri", "Tarabai Park", "Kasaba Bawada"],
  },
];

const STREETS = ["Station", "Main", "Temple", "Market", "Link", "Ring", "College", "Lake"];

// {f}: first name, {l}: last name, {a}: area, {c}: city.
const CLIENT_NAMES = {
  DOCTOR: ["Dr. {f} {l}"],
  CHEMIST: ["{l} Medical", "{f} Pharmacy", "New {a} Medicos", "{l} Chemists"],
  STOCKIST: ["{l} Pharma Distributors", "{c} Medi Agencies", "{f} Healthcare Agencies"],
  RETAILER: ["{f} Kirana Stores", "{l} General Store", "Shree {f} Provisions", "{a} Super Mart"],
  WHOLESALER: ["{l} Traders", "{f} Wholesale Mart", "{c} Trading Co."],
  DISTRIBUTOR: ["{l} Distributors", "{c} Sales Corporation", "{f} Enterprises"],
  "FIELD_SERVICE:CUSTOMER": [
    "{f} {l}", "{f} {l}", "Hotel {f} Residency", "{l} Clinic", "{a} Co-op Housing Society",
  ],
  SITE: ["{l} Tech Park", "{a} Mall", "{f} Heights", "{c} Business Centre", "{a} Hospital"],
  CUSTOMER: ["{f} {l}"],
  PARTNER: ["{l} Associates", "{f} Insurance Point", "{c} Financial Services"],
  GENERIC: ["{l} Enterprises", "{f} Solutions", "{l} & Sons", "{a} Services"],
};

// Visit notes per industry; anything else uses DEFAULT.
const VISIT_NOTES = {
  PHARMA: [
    "Detailed the new product range; asked for samples next visit.",
    "Discussed prescriptions for the quarter.",
    "Followed up on last month's order; stock is fine.",
    "Shared the latest product literature.",
  ],
  FMCG: [
    "Took the monthly order; shelf display checked.",
    "Placed new scheme posters; order to follow.",
    "Collected payment and checked stock.",
  ],
  FIELD_SERVICE: [
    "Routine service done; unit working well.",
    "Cleaned filters and checked gas pressure.",
    "Replaced a faulty part; customer satisfied.",
    "Inspection done; next service in three months.",
  ],
  FINANCE: [
    "Explained the renewal options.",
    "Collected documents for the new policy.",
    "Reviewed the portfolio with the customer.",
  ],
  DEFAULT: [
    "Met the client and discussed requirements.",
    "Follow-up visit; shared an updated price list.",
    "Routine visit completed.",
  ],
};

// Name of the visit type created when the company has none.
const VISIT_TYPE_NAMES = { FIELD_SERVICE: "Service visit", FINANCE: "Customer meeting" };

module.exports = {
  FIRST_NAMES, LAST_NAMES, CITIES, STREETS, CLIENT_NAMES, VISIT_NOTES, VISIT_TYPE_NAMES,
};
