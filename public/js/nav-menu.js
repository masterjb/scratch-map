// The menu button of the collapsed navbar (views/includes/navbar.pug, below the collapse breakpoint
// in public/css/style.css). It opens and closes the link list and keeps aria-expanded in step, so a
// screen reader announces the button as "Menu, collapsed" or "expanded". The button sits before the
// list in the markup, so Tab goes from the button into the open menu without moving focus by script.
// Kept out of the template so test/nav-menu.test.js can run it.
(function () {
  var navToggle = document.querySelector('.nav-toggle');
  var navMenu = document.querySelector('.navbar ul');
  var navLinks = document.querySelectorAll('.navbar a');

  function toggleClick() {
    navToggle.classList.toggle('toggle-open');
    navMenu.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(navMenu.classList.contains('open')));
  }

  function navLinkClick() {
    if (navMenu.classList.contains('open')) {
      navToggle.click();
    }
  }

  navToggle.addEventListener('click', toggleClick);
  navLinks.forEach(function (elem) {
    elem.addEventListener('click', navLinkClick);
  });
})();
