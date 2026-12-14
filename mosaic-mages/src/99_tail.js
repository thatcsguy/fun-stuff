/* Mosaic Mages - 99_tail.js : boot. */
(function (MM) {
  'use strict';
  function go() {
    try { MM.UI.boot(); } catch (e) { if (window.console) console.error(e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})(typeof globalThis !== 'undefined' ? globalThis.MM : window.MM);
