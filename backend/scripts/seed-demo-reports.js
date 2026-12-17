// Replaced by seed-demo-data.js, which builds demo data for any industry (not only pharma)
// and covers every dashboard. This name still works and takes the same options, so
// `node scripts/seed-demo-reports.js --remove --yes --companies 1,2` still removes the demo
// data this script used to add (same DEMO_DATA tag).
const seedDemoData = require("./seed-demo-data");

if (require.main === module) seedDemoData.runCli();

module.exports = seedDemoData;
