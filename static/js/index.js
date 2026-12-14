document.addEventListener("DOMContentLoaded", () => {
  // Smooth-scroll for in-page links.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const selector = link.getAttribute("href");
      if (!selector || selector === "#") return;
      const target = document.querySelector(selector);
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  // Bootstrap accordion and responsive navigation are initialized by bootstrap.bundle.min.js.

  // Lightweight reveal animation, only when an element already has a suitable class.
  const revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealItems.length) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach((item) => observer.observe(item));
  }

  // Newsletter form: client-side validation only; no email is sent or stored.
  const newsletterForm = document.querySelector("#newsletterForm, [data-newsletter-form]");
  if (newsletterForm) {
    newsletterForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const emailInput = newsletterForm.querySelector('input[type="email"]');
      const message = newsletterForm.querySelector(".newsletter-message, [data-newsletter-message]");
      if (!emailInput || !emailInput.checkValidity()) {
        if (emailInput) emailInput.reportValidity();
        return;
      }
      if (message) {
        message.textContent = "Thanks! Newsletter subscription is a UI demo and has not been submitted.";
        message.setAttribute("role", "status");
      } else {
        alert("Thanks! This newsletter form is currently a demo and does not submit your email.");
      }
      newsletterForm.reset();
    });
  }

  const year = document.querySelector("[data-current-year], #currentYear");
  if (year) year.textContent = new Date().getFullYear();
});
