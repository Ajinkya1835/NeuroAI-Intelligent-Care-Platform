// Ordered list of one-time migrations. Never edit or reorder an applied migration;
// add a new file with a new id instead.
module.exports = [
  require('./001-v2-schema'),
  require('./002-demo-data')
];
