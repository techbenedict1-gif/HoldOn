'use strict';
const { investigate } = require('./orchestrator'), browser = require('./browser');
const browserRunner = browser.available() ? (url, o) => browser.render(url, o) : null;
module.exports = { investigate, browserRunner, browserAvailable: browser.available() , urlx: require('./urlx'), guard: require('./guard'), jobs: require('./jobs') };
