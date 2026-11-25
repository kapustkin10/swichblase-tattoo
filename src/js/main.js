const menuButton = document.querySelector(".navigation__menu");
const navLinks = document.querySelector(".navigation__links");

if (menuButton && navLinks) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isOpen));
    navLinks.classList.toggle("navigation__links--open", !isOpen);
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("navigation__links--open");
      menuButton.setAttribute("aria-expanded", "false");
    });
  });
}

// Reveal sections softly as they enter the viewport.
const revealTargets = document.querySelectorAll(".about__layout, .portfolio__intro, .portfolio__item, .try-on__layout, .contacts__content");
const revealObserver = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

revealTargets.forEach((target) => {
  target.classList.add("reveal");
  revealObserver.observe(target);
});

// Native smooth scrolling is used deliberately: it stays lightweight and respects reduced motion.
document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener("click", (event) => {
    const target = document.querySelector(anchor.getAttribute("href"));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
});
