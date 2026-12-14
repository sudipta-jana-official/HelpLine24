(() => {
  "use strict";

  const tabs = [...document.querySelectorAll(".auth-tab")];
  const tabBar = document.querySelector(".auth-tabs");
  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");
  const heading = document.getElementById("formHeading");
  const subheading = document.getElementById("formSubheading");
  const switchPrompt = document.getElementById("switchPrompt");

  function setTab(tabName, updateHash = true) {
    const signup = tabName === "signup";
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    tabBar?.classList.toggle("signup-mode", signup);
    loginForm?.classList.toggle("active", !signup);
    signupForm?.classList.toggle("active", signup);

    if (heading) heading.innerHTML = signup ? "Create your account<span>.</span>" : "Welcome back<span>.</span>";
    if (subheading) subheading.textContent = signup
      ? "Start your healthcare journey with MediAssist AI."
      : "Sign in to continue to your personal health space.";
    if (switchPrompt) {
      switchPrompt.innerHTML = signup
        ? 'Already have an account? <button type="button" data-switch="login">Sign in</button>'
        : 'New to MediAssist? <button type="button" data-switch="signup">Create an account</button>';
    }
    if (updateHash && history.replaceState) {
      history.replaceState(null, "", `#${tabName}`);
    }
    const firstInput = (signup ? signupForm : loginForm)?.querySelector("input");
    if (firstInput && window.matchMedia("(max-width: 680px)").matches) {
      // Avoid forced focus on page load; focus is only moved after a user changes tabs.
    }
  }

  tabs.forEach((tab) => tab.addEventListener("click", () => setTab(tab.dataset.tab)));
  document.addEventListener("click", (event) => {
    const switchButton = event.target.closest("[data-switch]");
    if (switchButton) setTab(switchButton.dataset.switch);
  });

  document.querySelectorAll(".password-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.password);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.innerHTML = show ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  const signup = document.getElementById("signupForm");
  const password = document.getElementById("signupPassword");
  const confirm = document.getElementById("confirmPassword");
  const passwordError = document.getElementById("passwordError");

  function validatePasswords() {
    if (!password || !confirm || !passwordError) return true;
    if (confirm.value && password.value !== confirm.value) {
      confirm.setCustomValidity("Passwords do not match.");
      passwordError.textContent = "The passwords do not match.";
      return false;
    }
    confirm.setCustomValidity("");
    passwordError.textContent = "";
    return true;
  }

  password?.addEventListener("input", validatePasswords);
  confirm?.addEventListener("input", validatePasswords);
  signup?.addEventListener("submit", (event) => {
    if (!validatePasswords()) {
      event.preventDefault();
      confirm?.reportValidity();
    }
  });

  const themeToggle = document.getElementById("themeToggle");
  themeToggle?.addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    themeToggle.innerHTML = isDark ? '<i class="bi bi-sun"></i>' : '<i class="bi bi-moon-stars"></i>';
    themeToggle.setAttribute("aria-label", isDark ? "Switch to light appearance" : "Switch to dark appearance");
  });

  // Restore the requested tab when redirected after a signup/login validation error.
  const initialTab = window.location.hash === "#signup" ? "signup" : "login";
  setTab(initialTab, false);
})();
