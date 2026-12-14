// 99_main.js: start the page.
(function (H) {
  'use strict';
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', H.UI.init);
    else H.UI.init();
  }
})(globalThis.H);
