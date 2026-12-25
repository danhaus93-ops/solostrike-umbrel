// Which theme a pool's dashboard wears, for the Strikers list (3.9.47).
//
// A theme is a choice of the browser, kept in the browser: the pool knows it only because the
// dashboard tells it (POST /api/network-stats/theme) and sends it along like the OS (platform.js).
// Several screens on one pool: the theme picked last counts. Only the id travels. Its name and
// color are the dashboard's, so an id it doesn't know gets no badge, whoever sent it.
'use strict';

const ID = /^[a-z][a-z0-9-]{1,19}$/;

function themeId(value) {
  return typeof value === 'string' && ID.test(value) ? value : null;
}

module.exports = { themeId };
