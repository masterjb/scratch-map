// Applies the stored theme choice before the first paint. views/layout.pug inlines this file into
// <head> ahead of the styles; as a separate request it would run too late and a dark page would
// flash light on every load. 'auto', no value, an unknown value or a blocked storage leave
// html[data-theme] unset, so the system theme applies. The key and the values are shared with
// public/js/theme-switch.js (docs/decisions/0001-dark-mode-theming.md).
(function () {
  try {
    var choice = localStorage.getItem('scratch-map-theme');
    if (choice === 'light' || choice === 'dark') {
      document.documentElement.dataset.theme = choice;
    }
  } catch (error) {
    // Storage blocked (private mode, disabled cookies): the system theme applies.
  }
})();
