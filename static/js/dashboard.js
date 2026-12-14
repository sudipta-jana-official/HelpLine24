
(() => {
  "use strict";

  // =========================================================
  // 1. COMMON HELPERS
  // =========================================================

  const $ = (id) => document.getElementById(id);

  const on = (id, event, callback) => {
    $(id)?.addEventListener(event, callback);
  };

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));

  const toast = (message) => {
    const element = $("appToast");
    const messageElement = $("toastMessage");

    if (element && messageElement && window.bootstrap?.Toast) {
      messageElement.textContent = message;

      window.bootstrap.Toast.getOrCreateInstance(element, {
        delay: 4200
      }).show();
    } else {
      console.warn(message);
    }
  };

  async function requestJSON(url, options = {}) {
    const response = await fetch(url, options);
    const contentType = response.headers.get("content-type") || "";

    let data;

    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = {
        error: text || "The server returned an invalid response."
      };
    }

    if (!response.ok) {
      throw new Error(
        data.error || `Request failed (${response.status})`
      );
    }

    return data;
  }

  const setText = (id, value) => {
    if ($(id)) $(id).textContent = value ?? "";
  };

  const setHTML = (id, value) => {
    if ($(id)) $(id).innerHTML = value ?? "";
  };

  const show = (id) => $(id)?.classList.remove("d-none");
  const hide = (id) => $(id)?.classList.add("d-none");

  let latestReportCard = {
    kind: "",
    title: "",
    body: "",
    date: ""
  };

  // =========================================================
  // 2. DATE AND YEAR
  // =========================================================

  setText(
    "todayDate",
    new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    }).format(new Date())
  );

  setText("yearNow", new Date().getFullYear());

  // =========================================================
  // 3. DASHBOARD NAVIGATION
  // =========================================================

  function activateView(view) {
    const activeView = view || "overview";

    document.querySelectorAll("main [data-view]").forEach((el) => {
      const views = (el.dataset.view || "").split(/\s+/);

      el.classList.toggle(
        "view-hidden",
        !views.includes(activeView)
      );
    });

    document.querySelectorAll(".side-nav a[data-view]").forEach((link) => {
      link.classList.toggle(
        "active",
        link.dataset.view === activeView
      );
    });

    document.querySelectorAll(".feature-grid, .lower-grid").forEach((group) => {
      const visibleChild = [...group.children].some(
        (child) => !child.classList.contains("view-hidden")
      );

      group.classList.toggle("view-hidden", !visibleChild);
    });

    if (activeView === "overview") {
      document.querySelector(".welcome-row")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    } else {
      $(activeView)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }

    $("sidebar")?.classList.remove("open");
  }

  document.querySelectorAll(".side-nav a[data-view]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      activateView(link.dataset.view);
    });
  });

  on("menuToggle", "click", () => {
    $("sidebar")?.classList.toggle("open");
  });

  // =========================================================
  // 4. DARK MODE
  // =========================================================

  function applyTheme() {
    const dark = localStorage.getItem("mediassist-theme") === "dark";

    document.body.classList.toggle("dark-mode", dark);

    if ($("themeToggle")) {
      $("themeToggle").innerHTML = dark
        ? '<i class="bi bi-sun"></i>'
        : '<i class="bi bi-moon-stars"></i>';
    }
  }

  applyTheme();

  on("themeToggle", "click", () => {
    const dark = document.body.classList.toggle("dark-mode");

    localStorage.setItem(
      "mediassist-theme",
      dark ? "dark" : "light"
    );

    applyTheme();
  });

  // =========================================================
  // 5. SAFETY BANNER
  // =========================================================

  on("dismissSafety", "click", () => {
    document.querySelector(".safety-banner")?.remove();
  });

  // =========================================================
  // 6. GLOBAL SEARCH / DISEASE SEARCH
  // =========================================================

  document.addEventListener("keydown", (event) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      $("globalSearch")?.focus();
    }
  });

  on("globalSearch", "keydown", async (event) => {
    if (event.key !== "Enter") return;

    const query = event.target.value.trim();

    if (!query) {
      return toast("Enter a disease name or health topic to search.");
    }

    const normalized = query.toLowerCase();

    const mapping = [
      ["departments-section", ["department", "pathway"]],
      ["symptom-section", ["symptom", "prediction"]],
      ["pdf-section", ["report", "pdf", "document"]],
      ["image-section", ["image analysis", "scan analysis", "x-ray tool", "mri tool"]],
      ["history-section", ["history", "activity"]]
    ];

    const found = mapping.find(([, words]) =>
      words.some((word) =>
        normalized === word || normalized.includes(word)
      )
    );

    if (found) {
      hide("diseaseSearchResults");
      activateView(found[0]);
      return;
    }

    if (
      normalized.includes("chat") ||
      normalized.includes("assistant")
    ) {
      hide("diseaseSearchResults");
      openChat();
      return;
    }

    const panel = $("diseaseSearchResults");

    if (!panel) {
      return toast("Disease search panel is unavailable.");
    }

    show("diseaseSearchResults");

    panel.innerHTML = `
      <div class="disease-search-loading">
        <span class="spinner-border spinner-border-sm"></span>
        Searching public disease references...
      </div>
    `;

    try {
      const data = await requestJSON(
        `/api/disease-search?q=${encodeURIComponent(query)}`
      );

      const image =
        data.thumbnail ||
        data.image?.url ||
        "";

      panel.innerHTML = `
        <div class="disease-result-head">
          <div>
            <span class="section-kicker">PUBLIC HEALTH REFERENCE</span>
            <h2>${escapeHTML(data.title)}</h2>
            <p>
              Educational overview from
              ${escapeHTML(data.source || "public reference sources")}
            </p>
          </div>

          <button
            type="button"
            class="icon-button"
            id="closeDiseaseSearch"
            aria-label="Close search results"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="disease-result-body">

          ${
            image
              ? `
                <figure class="disease-demo-image">
                  <img
                    src="${escapeHTML(image)}"
                    alt="Illustrative image related to ${escapeHTML(data.title)}"
                    loading="lazy"
                    onerror="this.onerror=null;this.closest('figure').classList.add('image-unavailable');this.remove();"
                  >
                  <figcaption>
                    Illustrative image, not a diagnostic reference.
                  </figcaption>
                </figure>
              `
              : ""
          }

          <div class="disease-result-copy">
            <p>${escapeHTML(data.extract)}</p>

            <p class="disease-disclaimer">
              <i class="bi bi-shield-exclamation"></i>
              ${escapeHTML(data.notice)}
            </p>

            ${
              data.source_url
                ? `
                  <a
                    class="disease-source-link"
                    href="${escapeHTML(data.source_url)}"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Read source article
                    <i class="bi bi-box-arrow-up-right"></i>
                  </a>
                `
                : ""
            }
          </div>
        </div>
      `;

      on("closeDiseaseSearch", "click", () => {
        hide("diseaseSearchResults");
      });

    } catch (error) {
      panel.innerHTML = `
        <div class="disease-search-error">
          <strong>Search unavailable</strong>
          <p>${escapeHTML(error.message)}</p>
          <button
            type="button"
            class="btn-secondary-action"
            id="closeDiseaseSearch"
          >
            Close
          </button>
        </div>
      `;

      on("closeDiseaseSearch", "click", () => {
        hide("diseaseSearchResults");
      });
    }
  });

  // =========================================================
  // 7. HEALTH HISTORY
  // =========================================================

  function renderHistory(rows) {
    const body = $("historyBody");

    if (!body) return;

    if (!Array.isArray(rows) || !rows.length) {
      body.innerHTML = `
        <tr>
          <td colspan="4" class="empty-state">
            No analyses yet. Your completed requests will appear here.
          </td>
        </tr>
      `;
      return;
    }

    body.innerHTML = rows.map((row) => `
      <tr>
        <td>${escapeHTML(row.summary)}</td>
        <td>${escapeHTML(row.created_at)}</td>
        <td>${escapeHTML(row.kind)}</td>
        <td>
          <span class="status-badge">
            ${escapeHTML(row.status)}
          </span>
        </td>
      </tr>
    `).join("");
  }

  async function loadHistory() {
    try {
      const data = await requestJSON("/api/health-summary");

      setText("metricAnalyses", data.analyses);
      setText("metricReports", data.reports);

      renderHistory(data.history);

    } catch (error) {
      console.warn("History loading failed:", error.message);
    }
  }

  on("refreshHistory", "click", loadHistory);

  // =========================================================
  // 8. DEPARTMENT DATA
  // =========================================================

  const departmentData = {
    general: {
      title: "General health",
      placeholder: "Describe symptoms, when they began, and what makes them better or worse.",
      accent: "blue",
      icon: "bi-clipboard2-pulse",
      extra: "What changed recently?",
      extraPlaceholder: "Recent illness, travel, food, sleep, or exposure (optional)"
    },

    cardiology: {
      title: "Heart & circulation",
      placeholder: "Describe palpitations, dizziness, swelling, or known blood-pressure concerns.",
      accent: "red",
      icon: "bi-heart-pulse",
      extra: "Relevant measurements (optional)",
      extraPlaceholder: "Blood pressure or pulse, if already measured"
    },

    diabetes: {
      title: "Diabetes & metabolism",
      placeholder: "Describe thirst, frequent urination, fatigue, shakiness, or measured glucose results.",
      accent: "amber",
      icon: "bi-droplet-half",
      extra: "Glucose measurements (optional)",
      extraPlaceholder: "Enter an existing measurement and unit"
    },

    respiratory: {
      title: "Respiratory health",
      placeholder: "Describe cough, fever, wheezing, congestion, and breathing changes.",
      accent: "teal",
      icon: "bi-lungs",
      extra: "Exposure or temperature (optional)",
      extraPlaceholder: "Temperature, known exposure, or existing oxygen reading"
    },

    neurology: {
      title: "Brain & nerves",
      placeholder: "Describe headache, dizziness, tingling, weakness, or other neurological symptoms.",
      accent: "violet",
      icon: "bi-activity",
      extra: "Onset pattern (optional)",
      extraPlaceholder: "Sudden or gradual onset"
    },

    skin: {
      title: "Skin health",
      placeholder: "Describe location, appearance, itch or pain, duration, and new exposures.",
      accent: "pink",
      icon: "bi-bandaid",
      extra: "Skin concern context (optional)",
      extraPlaceholder: "Location, recent products, or exposure"
    },

    digestive: {
      title: "Digestive health",
      placeholder: "Describe abdominal discomfort, nausea, bowel changes, reflux, or food-related patterns.",
      accent: "green",
      icon: "bi-emoji-smile",
      extra: "Food / hydration context (optional)",
      extraPlaceholder: "Any pattern noticed with food or hydration"
    },

    urinary: {
      title: "Urinary health",
      placeholder: "Describe urinary discomfort, frequency, urine changes, fever, or flank pain.",
      accent: "indigo",
      icon: "bi-water",
      extra: "Relevant context (optional)",
      extraPlaceholder: "Fluid changes or symptom timeline"
    },

    "women-health": {
      title: "Women's health",
      placeholder: "Describe the concern, timing, and relevant symptoms. Avoid identifying details.",
      accent: "rose",
      icon: "bi-person-hearts",
      extra: "Timing context (optional)",
      extraPlaceholder: "Cycle timing or other relevant context, if comfortable"
    }
  };

  function selectDepartment(card, open = true) {
    if (!card) return;

    const key = card.dataset.department;
    const info = departmentData[key] || departmentData.general;

    document.querySelectorAll(".department-card").forEach((item) => {
      item.classList.toggle("active", item === card);
    });

    if ($("departmentKey")) $("departmentKey").value = key;

    setText("departmentTitle", `${info.title} intake`);

    if ($("symptoms")) {
      $("symptoms").placeholder = info.placeholder;
    }

    if ($("departmentExtras")) {
      $("departmentExtras").innerHTML = `
        <label class="field-label" for="departmentExtra">
          ${escapeHTML(info.extra)}
        </label>

        <input
          class="form-control custom-input"
          id="departmentExtra"
          maxlength="500"
          placeholder="${escapeHTML(info.extraPlaceholder)}"
        >
      `;
    }

    if ($("symptom-section")) {
      $("symptom-section").dataset.departmentTheme = info.accent;
    }

    $("symptomSectionIcon")?.setAttribute(
      "class",
      `bi ${info.icon}`
    );

    setText("departmentThemeLabel", info.title);

    if (open) activateView("symptom-section");
  }

  document.querySelectorAll(".department-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectDepartment(card, true);
    });
  });

  selectDepartment(
    document.querySelector('.department-card[data-department="general"]'),
    false
  );

  activateView("overview");

  // =========================================================
  // 9. DOWNLOAD BUTTON HELPER
  // =========================================================

  function showDownloadButton(id) {
    [
      "downloadSymptomCard",
      "downloadReportCard",
      "downloadImageCard"
    ].forEach((buttonId) => {
      $(buttonId)?.classList.toggle(
        "d-none",
        buttonId !== id
      );
    });
  }

  // =========================================================
  // 10. SYMPTOM ANALYSIS
  // =========================================================

  on("symptomForm", "submit", async (event) => {
    event.preventDefault();

    const button = $("predictBtn");
    const result = $("predictionResult");

    if (!button || !result || !$("symptoms")) return;

    const symptoms = $("symptoms").value.trim();

    const context = [
      ...document.querySelectorAll('input[name="context"]:checked')
    ].map((element) => element.value);

    const extra = $("departmentExtra")?.value.trim();

    if (symptoms.length < 8) {
      return toast("Please describe symptoms in a little more detail.");
    }

    button.disabled = true;
    button.innerHTML = `
      <span class="spinner-border spinner-border-sm"></span>
      Reviewing symptoms...
    `;

    result.classList.remove("d-none");

    result.innerHTML = `
      <div class="loading-line">
        <span class="spinner-border spinner-border-sm"></span>
        Reviewing your information...
      </div>
    `;

    try {
      const data = await requestJSON("/api/predict-symptoms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          symptoms: symptoms + (
            extra ? ` Additional context: ${extra}` : ""
          ),
          severity: $("severity")?.value || "",
          duration: $("duration")?.value || "",
          context,
          department: $("departmentKey")?.value || "general"
        })
      });

      const results = (data.results || [])
        .map((item) => {
          const label = typeof item === "string"
            ? item
            : item.label;

          return label
            ? `<li>${escapeHTML(label)}</li>`
            : "";
        })
        .filter(Boolean)
        .join("");

      const causes = (data.possible_causes || [])
        .map((item) => `<li>${escapeHTML(item)}</li>`)
        .join("");

      const selfCare = (data.self_care || [])
        .map((item) => `<li>${escapeHTML(item)}</li>`)
        .join("");

      const questions = (data.follow_up_questions || [])
        .map((item) => `<li>${escapeHTML(item)}</li>`)
        .join("");

      result.innerHTML = `
        <h3>
          <i class="bi bi-stars"></i>
          ${escapeHTML(data.headline || "Symptom exploration completed")}
        </h3>

        ${
          data.urgent
            ? `
              <div class="warning-text">
                <strong>Urgent:</strong>
                Seek immediate medical assessment if symptoms are severe
                or you may be in immediate danger.
              </div>
            `
            : ""
        }

        ${
          data.explanation
            ? `<p>${escapeHTML(data.explanation)}</p>`
            : ""
        }

        ${
          results
            ? `
              <h5>Possible conditions to discuss with a clinician</h5>
              <ul>${results}</ul>
            `
            : ""
        }

        ${
          causes
            ? `
              <h5>Possible contributing factors</h5>
              <ul>${causes}</ul>
            `
            : ""
        }

        ${
          selfCare
            ? `
              <h5>General self-care information</h5>
              <ul>${selfCare}</ul>
            `
            : ""
        }

        ${
          questions
            ? `
              <h5>Follow-up questions</h5>
              <ul>${questions}</ul>
            `
            : ""
        }

        ${
          data.seek_care
            ? `
              <p>
                <strong>When to seek medical care:</strong>
                ${escapeHTML(data.seek_care)}
              </p>
            `
            : ""
        }

        <p class="mb-0 text-muted">
          ${escapeHTML(data.notice || "This information is educational and is not a medical diagnosis.")}
        </p>
      `;

      const possibleLabels = (data.results || [])
        .map((item) => typeof item === "string" ? item : item.label)
        .filter(Boolean);

      latestReportCard = {
        kind: "Symptom exploration",
        title: `${departmentData[$("departmentKey")?.value]?.title || "General health"} — exploratory output`,
        body: [
          `Symptoms: ${symptoms}`,
          `Severity: ${$("severity")?.value || ""}`,
          `Duration: ${$("duration")?.value || ""}`,
          `Possible conditions: ${possibleLabels.join(", ")}`,
          `Explanation: ${data.explanation || ""}`,
          `Possible causes: ${(data.possible_causes || []).join(", ")}`,
          `Notice: ${data.notice || ""}`
        ].join("\n"),
        date: new Date().toLocaleString()
      };

      showDownloadButton("downloadSymptomCard");
      loadHistory();

    } catch (error) {
      result.innerHTML = `
        <h3>
          <i class="bi bi-exclamation-circle"></i>
          Analysis not completed
        </h3>

        <p>${escapeHTML(error.message)}</p>

        <p class="mb-0 text-muted">
          Check the Flask server, Gemini API configuration
          and provider availability.
        </p>
      `;

      hide("downloadSymptomCard");
      toast(error.message);

    } finally {
      button.disabled = false;
      button.innerHTML = `
        <i class="bi bi-stars"></i>
        Explore possible conditions
      `;
    }
  });

  // =========================================================
  // 11. REPORT UPLOAD
  // =========================================================

  const reportInput = $("reportFile");
  const reportDrop = $("reportDrop");

  reportDrop?.addEventListener("dragover", (event) => {
    event.preventDefault();
    reportDrop.classList.add("dragging");
  });

  reportDrop?.addEventListener("dragleave", () => {
    reportDrop.classList.remove("dragging");
  });

  reportDrop?.addEventListener("drop", (event) => {
    event.preventDefault();
    reportDrop.classList.remove("dragging");

    if (event.dataTransfer?.files?.length && reportInput) {
      reportInput.files = event.dataTransfer.files;
    }
  });

  on("reportForm", "submit", async (event) => {
    event.preventDefault();

    const file = reportInput?.files?.[0];

    if (!file) {
      return toast("Choose a PDF or TXT report first.");
    }

    if (file.size > 8 * 1024 * 1024) {
      return toast("Maximum report size is 8 MB.");
    }

    const button = $("reportBtn");
    const result = $("reportResult");

    if (!button || !result) return;

    button.disabled = true;
    button.innerHTML = `
      <span class="spinner-border spinner-border-sm"></span>
      Reviewing report...
    `;

    show("reportResult");

    result.innerHTML = `
      <div class="loading-line">
        <span class="spinner-border spinner-border-sm"></span>
        Reading the report and preparing a summary...
      </div>
    `;

    const form = new FormData();
    form.append("file", file);

    try {
      const data = await requestJSON("/api/summarize-report", {
        method: "POST",
        body: form
      });

      result.innerHTML = `
        <h3>Report summary</h3>
        <p>${escapeHTML(data.summary || "No summary returned.")}</p>
        <p class="mb-0 warning-text">
          ${escapeHTML(data.notice || "This summary is informational only.")}
        </p>
      `;

      latestReportCard = {
        kind: "Medical report summary",
        title: `Summary of ${file.name}`,
        body: [
          `Uploaded file: ${file.name}`,
          `AI summary: ${data.summary || ""}`,
          `Notice: ${data.notice || ""}`
        ].join("\n"),
        date: new Date().toLocaleString()
      };

      showDownloadButton("downloadReportCard");
      loadHistory();

    } catch (error) {
      result.innerHTML = `
        <h3>Report not summarized</h3>
        <p>${escapeHTML(error.message)}</p>
        <p class="mb-0 text-muted">
          Check PDF text extraction, Flask server
          and Gemini API configuration.
        </p>
      `;

      hide("downloadReportCard");
      toast(error.message);

    } finally {
      button.disabled = false;
      button.innerHTML = `
        <i class="bi bi-file-earmark-text"></i>
        Summarize report
      `;
    }
  });

  // =========================================================
  // 12. IMAGE PREVIEW
  // =========================================================

  on("imageFile", "change", () => {
    const file = $("imageFile")?.files?.[0];

    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      $("imageFile").value = "";
      return toast("Maximum image size is 8 MB.");
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      $("imageFile").value = "";
      return toast("Choose a JPG, PNG, or WEBP image.");
    }

    const preview = $("imagePreview");

    if (preview) {
      if (preview.dataset.objectUrl) {
        URL.revokeObjectURL(preview.dataset.objectUrl);
      }

      const objectUrl = URL.createObjectURL(file);

      preview.src = objectUrl;
      preview.dataset.objectUrl = objectUrl;
      preview.classList.remove("d-none");
    }

    hide("imageMessage");
  });

  // =========================================================
  // 13. IMAGE ANALYSIS
  // =========================================================

  on("analyzeImageBtn", "click", async () => {
    const file = $("imageFile")?.files?.[0];

    if (!file) {
      return toast("Choose an image first.");
    }

    const scanType =
      document.querySelector('input[name="scanType"]:checked')?.value ||
      "skin-condition";

    const button = $("analyzeImageBtn");
    const output = $("imageMessage");

    if (!button || !output) return;

    button.disabled = true;
    button.innerHTML = `
      <span class="spinner-border spinner-border-sm"></span>
      Reviewing image...
    `;

    show("imageMessage");
    output.textContent = "Preparing image analysis...";

    const form = new FormData();
    form.append("file", file);
    form.append("scan_type", scanType);

    try {
      const data = await requestJSON("/api/analyze-image", {
        method: "POST",
        body: form
      });

      const results = (data.results || [])
        .map((item) => {
          const label = typeof item === "string"
            ? item
            : item.label || item.description;

          return label
            ? `<li>${escapeHTML(label)}</li>`
            : "";
        })
        .filter(Boolean)
        .join("");

      output.innerHTML = `
        <h3>
          <i class="bi bi-image"></i>
          Image analysis information
        </h3>

        <p>
          <strong>Selected pathway:</strong>
          ${escapeHTML(data.scan_type || scanType)}
        </p>

        ${
          data.description
            ? `
              <div class="image-analysis-description">
                <h5>Analysis information</h5>
                <p>${escapeHTML(data.description)}</p>
              </div>
            `
            : ""
        }

        ${
          results
            ? `
              <div class="image-model-result">
                <h5>Additional information</h5>
                <ul>${results}</ul>
              </div>
            `
            : ""
        }

        <p class="warning-text mb-0">
          ${escapeHTML(data.notice || "Image analysis is informational only and cannot confirm a medical condition.")}
        </p>
      `;

      const labels = (data.results || [])
        .map((item) =>
          typeof item === "string"
            ? item
            : item.label || item.description || ""
        )
        .filter(Boolean);

      latestReportCard = {
        kind: "Medical image information",
        title: `${data.scan_type || scanType} — ${file.name}`,
        body: [
          `Image file: ${file.name}`,
          `Pathway: ${data.scan_type || scanType}`,
          `Description: ${data.description || "Not available"}`,
          `Additional information: ${labels.join("; ")}`,
          `Notice: ${data.notice || ""}`
        ].join("\n"),
        date: new Date().toLocaleString()
      };

      showDownloadButton("downloadImageCard");
      loadHistory();

    } catch (error) {
      output.innerHTML = `
        <h3>Image analysis unavailable</h3>
        <p>${escapeHTML(error.message)}</p>
        <p class="text-muted mb-0">
          No medical diagnosis has been generated.
          Check the Flask server and image analysis configuration.
        </p>
      `;

      hide("downloadImageCard");
      toast(error.message);

    } finally {
      button.disabled = false;
      button.innerHTML = `
        <i class="bi bi-stars"></i>
        Analyze image
      `;
    }
  });

  // =========================================================
  // 14. CHATBOT
  // =========================================================

  const assistantSection = $("assistant-section");

  if (assistantSection && $("chatMount")) {
    assistantSection.removeAttribute("data-view");
    $("chatMount").appendChild(assistantSection);
    assistantSection.classList.add("chat-in-popover");
  }

  function openChat() {
    show("chatPopover");
    $("chatLauncher")?.classList.add("opened");
    $("chatMessage")?.focus();
  }

  function closeChat() {
    hide("chatPopover");
    $("chatLauncher")?.classList.remove("opened");
  }

  on("chatLauncher", "click", () => {
    if ($("chatPopover")?.classList.contains("d-none")) {
      openChat();
    } else {
      closeChat();
    }
  });

  on("chatNavLink", "click", (event) => {
    event.preventDefault();
    openChat();
    $("sidebar")?.classList.remove("open");
  });

  on("assistantJump", "click", openChat);
  on("closeChat", "click", closeChat);

  function appendChat(role, message) {
    const messages = $("chatMessages");

    if (!messages) return null;

    const bubble = document.createElement("div");

    bubble.className =
      `chat-bubble ${role === "user" ? "user-bubble" : "assistant-bubble"}`;

    const avatar = document.createElement("span");
    avatar.className = "chat-avatar";

    avatar.innerHTML = role === "user"
      ? '<i class="bi bi-person-fill"></i>'
      : '<i class="bi bi-stars"></i>';

    const content = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = role === "user" ? "You" : "MediAssist AI";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    content.append(name, paragraph);
    bubble.append(avatar, content);
    messages.append(bubble);

    messages.scrollTop = messages.scrollHeight;

    return paragraph;
  }

  on("chatForm", "submit", async (event) => {
    event.preventDefault();

    const input = $("chatMessage");
    const button = $("chatSend");

    if (!input || !button) return;

    const message = input.value.trim();

    if (!message) return;

    appendChat("user", message);

    input.value = "";
    button.disabled = true;

    const pending = appendChat(
      "assistant",
      "Connecting to the health information assistant..."
    );

    try {
      const data = await requestJSON("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ message })
      });

      if (pending) {
        pending.textContent = [
          data.answer || "No answer was returned.",
          data.notice || ""
        ].filter(Boolean).join("\n\n");
      }

      loadHistory();

    } catch (error) {
      if (pending) {
        pending.textContent =
          `The health information assistant is temporarily unavailable. ${error.message}`;
      }
    } finally {
      button.disabled = false;
      input.focus();
    }
  });

  // =========================================================
  // 15. PROFILE MENU
  // =========================================================

  on("profileButton", "click", () => {
    $("profileMenu")?.classList.toggle("d-none");

    if ($("profileButton")) {
      $("profileButton").setAttribute(
        "aria-expanded",
        String(!$("profileMenu")?.classList.contains("d-none"))
      );
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-wrap")) {
      hide("profileMenu");
      $("profileButton")?.setAttribute("aria-expanded", "false");
    }
  });

  // =========================================================
  // 16. PROFILE EDIT
  // =========================================================

  const profileModal = $("profileModal");

  async function openProfile() {
    hide("profileMenu");
    setText("profileFeedback", "Loading profile...");
    show("profileModal");

    try {
      const data = await requestJSON("/api/profile");

      const map = {
        name: "profileName",
        email: "profileEmail",
        phone: "profilePhone",
        date_of_birth: "profileDob",
        gender: "profileGender",
        emergency_contact: "profileEmergency",
        allergies: "profileAllergies"
      };

      Object.entries(map).forEach(([key, id]) => {
        if ($(id)) $(id).value = data[key] || "";
      });

      setText("profileFeedback", "");
      setText("profileMenuName", data.name);
      setText("profileMenuEmail", data.email);

    } catch (error) {
      setText("profileFeedback", error.message);
    }
  }

  on("editProfileBtn", "click", openProfile);

  function closeProfile() {
    hide("profileModal");
  }

  on("closeProfileModal", "click", closeProfile);
  on("cancelProfile", "click", closeProfile);

  profileModal?.addEventListener("click", (event) => {
    if (event.target === profileModal) {
      closeProfile();
    }
  });

  on("profileForm", "submit", async (event) => {
    event.preventDefault();

    const button = $("saveProfileBtn");

    if (!button) return;

    button.disabled = true;
    setText("profileFeedback", "Saving...");

    const payload = Object.fromEntries(
      new FormData(event.currentTarget).entries()
    );

    try {
      const data = await requestJSON("/api/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const profile = data.profile || {};

      setText("profileFeedback", data.message || "Profile updated.");

      setText("profileNameTop", profile.name);
      setText("profileInitial", profile.name?.slice(0, 1).toUpperCase());

      setText("profileMenuName", profile.name);
      setText("profileMenuEmail", profile.email);

      document.querySelectorAll(".user-details strong").forEach((el) => {
        el.textContent = profile.name || "";
      });

      document.querySelectorAll(".user-avatar").forEach((el) => {
        el.textContent = profile.name?.slice(0, 1).toUpperCase() || "";
      });

      const welcome = document.querySelector(".welcome-row h1");

      if (welcome && profile.name) {
        welcome.replaceChildren(
          document.createTextNode(`Welcome back, ${profile.name} `)
        );

        const wave = document.createElement("span");
        wave.className = "wave";
        wave.textContent = "✦";

        welcome.append(wave);
      }

      toast("Profile updated.");

      setTimeout(closeProfile, 900);

    } catch (error) {
      setText("profileFeedback", error.message);
    } finally {
      button.disabled = false;
    }
  });

  // =========================================================
  // 17. DOWNLOAD PDF CARE CARD
  // =========================================================

  function downloadCareCard() {
    if (!latestReportCard.body) {
      return toast("Complete an analysis first to create a report card.");
    }

    if (!window.jspdf?.jsPDF) {
      return toast("PDF library unavailable. Check your internet connection.");
    }

    const { jsPDF } = window.jspdf;

    const doc = new jsPDF({
      unit: "mm",
      format: "a4"
    });

    const left = 17;
    const width = 176;
    let y = 19;

    doc.setFillColor(37, 99, 235);
    doc.roundedRect(13, 11, 184, 24, 4, 4, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);

    doc.text("HelpLine 24/7 - MediAssist AI", left, 21);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    doc.text(
      "Personal health information card - Not a diagnosis or prescription",
      left,
      28
    );

    y = 46;

    doc.setTextColor(30, 38, 62);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);

    const titleLines = doc.splitTextToSize(
      latestReportCard.title || latestReportCard.kind,
      width
    );

    doc.text(titleLines, left, y);
    y += titleLines.length * 7 + 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(95, 103, 125);

    doc.text(
      `Generated: ${latestReportCard.date || new Date().toLocaleString()}`,
      left,
      y
    );

    y += 10;

    doc.setTextColor(38, 45, 65);
    doc.setFontSize(10);

    const bodyLines = doc.splitTextToSize(
      latestReportCard.body,
      width
    );

    bodyLines.forEach((line) => {
      if (y > 265) {
        doc.addPage();
        y = 20;
      }

      doc.text(line, left, y);
      y += 5;
    });

    if (y > 265) {
      doc.addPage();
      y = 20;
    }

    y += 8;

    doc.setDrawColor(220, 224, 236);
    doc.line(left, y, left + width, y);

    y += 9;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(38, 45, 65);

    doc.text(
      "Clinician-confirmed care plan / requirements",
      left,
      y
    );

    y += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    const noteLines = doc.splitTextToSize(
      "Complete this section with your clinician or pharmacist. No medicines are prescribed by this AI report.",
      width
    );

    noteLines.forEach((line) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      doc.text(line, left, y);
      y += 5;
    });

    y += 7;

    const blankLines = [
      "Medicine / supply: ______________________________",
      "Instructions: ___________________________________",
      "Follow-up / tests: _______________________________"
    ];

    blankLines.forEach((line) => {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }

      doc.text(line, left, y);
      y += 9;
    });

    if (y > 275) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(8);
    doc.setTextColor(125, 125, 140);

    doc.text(
      "For emergencies in India, call 112 or seek immediate professional care.",
      left,
      y + 5,
      { maxWidth: width }
    );

    doc.save(
      `HelpLine24-7-report-${new Date().toISOString().slice(0, 10)}.pdf`
    );
  }

  on("downloadSymptomCard", "click", downloadCareCard);
  on("downloadReportCard", "click", downloadCareCard);
  on("downloadImageCard", "click", downloadCareCard);

  // =========================================================
  // 18. AI MODEL STATUS
  // =========================================================

  async function loadModelStatus() {
    try {
      const data = await requestJSON("/api/model-status");

      console.info("MediAssist AI service status:", data);

      const statusElement = $("modelStatus");

      if (statusElement) {
        statusElement.textContent = data.token_configured
          ? "AI service configured"
          : "AI service configuration required";

        statusElement.classList.toggle(
          "text-success",
          Boolean(data.token_configured)
        );

        statusElement.classList.toggle(
          "text-danger",
          !data.token_configured
        );
      }

    } catch (error) {
      console.warn("Model status unavailable:", error.message);

      if ($("modelStatus")) {
        $("modelStatus").textContent = "Service status unavailable";
      }
    }
  }

  // =========================================================
  // 19. INITIALIZE DASHBOARD
  // =========================================================

  loadModelStatus();
  loadHistory();

})();
