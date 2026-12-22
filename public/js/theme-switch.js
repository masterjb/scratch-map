// The Auto / Light / Dark switch in the navbar (views/includes/navbar.pug). It stores the choice
// under the key public/js/theme-init.js reads on the next page load and applies it at once.
// The switch is hidden in the markup and shown here, so a browser without JavaScript does not
// offer buttons that do nothing; it follows the system theme.
(function () {
  var STORE_KEY = 'scratch-map-theme';
  var CHOICES = ['auto', 'light', 'dark'];
  var buttons = document.querySelectorAll('[data-theme-choice]');

  function stored() {
    try {
      var value = localStorage.getItem(STORE_KEY);
      return CHOICES.indexOf(value) > -1 ? value : 'auto';
    } catch (error) {
      return 'auto';
    }
  }

  function show(choice) {
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === choice));
    });
  }

  function choose(choice) {
    if (choice === 'auto') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = choice;
    }
    show(choice);
    try {
      localStorage.setItem(STORE_KEY, choice);
    } catch (error) {
      // Storage blocked: the choice holds for this page only.
    }
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      choose(button.dataset.themeChoice);
    });
  });
  show(stored());

  var group = document.querySelector('.theme-switch');
  if (group) group.hidden = false;
})();
