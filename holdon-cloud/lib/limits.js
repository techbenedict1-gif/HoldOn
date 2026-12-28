/* HoldOn is free. There are no plans, prices or quotas. These fair-use rate limits (requests per second, per key)
   exist only so that one caller cannot knock the service over for everyone else. */
const RPS = { consumer: 10, business: 30, developer: 30, telco: 500 };
const rpsFor = tenant => RPS[tenant && tenant.type] || RPS.consumer;
module.exports = { RPS, rpsFor };
