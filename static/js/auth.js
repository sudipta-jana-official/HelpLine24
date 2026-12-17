
(() => {
  "use strict";

  // ==========================================
  // 1. DOM ELEMENTS
  // ==========================================

  const tabs = [...document.querySelectorAll(".auth-tab")];
  const tabBar = document.querySelector(".auth-tabs");

  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");

  const heading = document.getElementById("formHeading");
  const subheading = document.getElementById("formSubheading");
  const switchPrompt = document.getElementById("switchPrompt");

  // ==========================================
  // 2. LOGIN / SIGNUP TAB SWITCHING
  // ==========================================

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

    if (heading) {
      heading.innerHTML = signup
        ? "Create your account<span>.</span>"
        : "Welcome back<span>.</span>";
    }

    if (subheading) {
      subheading.textContent = signup
        ? "Join HelpLine24/7 and start your healthcare journey."
        : "Sign in to continue to your personal health space.";
    }

    if (switchPrompt) {
      switchPrompt.innerHTML = signup
        ? 'Already have an account? <button type="button" data-switch="login">Sign in</button>'
        : 'New to HelpLine24/7? <button type="button" data-switch="signup">Create an account</button>';
    }

    if (updateHash) {
      history.replaceState(null, "", `#${tabName}`);
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      setTab(tab.dataset.tab);
    });
  });

  document.addEventListener("click", (event) => {
    const switchButton = event.target.closest("[data-switch]");

    if (switchButton) {
      setTab(switchButton.dataset.switch);
    }
  });

  // ==========================================
  // 3. PASSWORD VISIBILITY
  // ==========================================

  document.querySelectorAll(".password-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.password);

      if (!input) return;

      const showPassword = input.type === "password";

      input.type = showPassword ? "text" : "password";

      button.innerHTML = showPassword
        ? '<i class="bi bi-eye"></i>'
        : '<i class="bi bi-eye-slash"></i>';

      button.setAttribute(
        "aria-label",
        showPassword ? "Hide password" : "Show password"
      );
    });
  });

  // ==========================================
  // 4. CONFIRM PASSWORD VALIDATION
  // ==========================================

  const password = document.getElementById("signupPassword");
  const confirm = document.getElementById("confirmPassword");
  const passwordError = document.getElementById("passwordError");

  function validatePasswords() {
    if (!password || !confirm || !passwordError) {
      return true;
    }

    if (confirm.value && password.value !== confirm.value) {
      confirm.setCustomValidity("Passwords do not match.");

      passwordError.textContent =
        "The passwords do not match.";

      return false;
    }

    confirm.setCustomValidity("");
    passwordError.textContent = "";

    return true;
  }

  password?.addEventListener("input", validatePasswords);
  confirm?.addEventListener("input", validatePasswords);

  signupForm?.addEventListener("submit", (event) => {
    if (!validatePasswords()) {
      event.preventDefault();
      confirm?.reportValidity();
    }
  });

  // ==========================================
  // 5. PERSISTENT DARK MODE
  // Shared key with dashboard.js
  // ==========================================

  const themeToggle = document.getElementById("themeToggle");

  function applyTheme() {
    const dark =
      localStorage.getItem("mediassist-theme") === "dark";

    document.body.classList.toggle("dark-mode", dark);

    if (themeToggle) {
      themeToggle.innerHTML = dark
        ? '<i class="bi bi-sun"></i>'
        : '<i class="bi bi-moon-stars"></i>';

      themeToggle.setAttribute(
        "aria-label",
        dark
          ? "Switch to light appearance"
          : "Switch to dark appearance"
      );
    }
  }

  applyTheme();

  themeToggle?.addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark-mode");

    localStorage.setItem(
      "mediassist-theme",
      dark ? "dark" : "light"
    );

    applyTheme();
  });

  // ==========================================
  // 6. RESTORE ACTIVE TAB
  // ==========================================

  const initialTab =
    window.location.hash === "#signup"
      ? "signup"
      : "login";

  setTab(initialTab, false);

})();
