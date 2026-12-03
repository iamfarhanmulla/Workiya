const crypto = require("node:crypto");

// Temporary passwords an admin hands out: easy to read aloud or copy from a sheet, different
// for every person, and only good until the first sign-in (the person must replace it then).
// 64 words x 64 words x 9000 numbers is about 36.9 million combinations; with the login
// lockout (5 wrong tries per 15 minutes) guessing one is not practical.
const WORDS = Object.freeze([
  "Tide", "Mango", "River", "Cedar", "Pearl", "Comet", "Maple", "Coral", "Lotus", "Amber",
  "Falcon", "Harbor", "Meadow", "Summit", "Willow", "Saffron", "Monsoon", "Orbit", "Tulsi",
  "Jasmine", "Granite", "Lantern", "Pepper", "Quartz", "Banyan", "Canyon", "Delta", "Ember",
  "Fern", "Glacier", "Hazel", "Indigo", "Juniper", "Kestrel", "Lagoon", "Marble", "Nectar",
  "Olive", "Pebble", "Quill", "Raven", "Sierra", "Tamarind", "Umber", "Velvet", "Walnut",
  "Yarrow", "Zephyr", "Anchor", "Beacon", "Cobalt", "Dune", "Echo", "Fable", "Garnet",
  "Horizon", "Island", "Jade", "Kite", "Lilac", "Mosaic", "Nova", "Opal", "Prism",
]);

function word() {
  return WORDS[crypto.randomInt(WORDS.length)];
}

function tempPassword() {
  return `${word()}-${word()}-${crypto.randomInt(1000, 10000)}`;
}

module.exports = { tempPassword, WORDS };
