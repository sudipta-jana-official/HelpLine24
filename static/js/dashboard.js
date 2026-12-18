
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
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const setText = (id, value) => {
    if ($(id)) $(id).textContent = value ?? "";
  };

  // Medication guidance is displayed only when the API explicitly returns it.
  // The UI never invents a drug, dose, or individualized schedule.
  const getMedicationGuidance = (data) => {
    const items = data?.medication_guidance || data?.medication_suggestions;
    if (!Array.isArray(items)) return [];

    return items.map((item) => {
      if (typeof item === "string") {
        return { name: item, purpose: "", pros: [], cons: [], timing: "" };
      }
      if (!item || typeof item !== "object") return null;
      const asList = (value) => Array.isArray(value)
        ? value.filter(Boolean).map(String)
        : (value ? [String(value)] : []);
      return {
        name: item.name || item.medicine_name || item.title || "Medication information",
        purpose: item.purpose || item.use || "",
        pros: asList(item.pros || item.benefits),
        cons: asList(item.cons || item.risks || item.side_effects),
        timing: item.timing || item.when_to_take || "Follow the product label or a clinician's instructions; no individual schedule is provided.",
        caution: item.caution || item.warnings || "Check allergies, existing conditions, pregnancy status, and interactions with a pharmacist or clinician.",
        source: item.source || item.review_status || "General information; not a prescription"
      };
    }).filter(Boolean);
  };

  const renderMedicationGuidance = (items) => {
    if (!Array.isArray(items) || !items.length) return "";
    return `
      <section class="medication-guidance-panel mt-3" aria-label="Medication information">
        <h5><i class="bi bi-capsule"></i> Medication information</h5>
        <p class="small text-muted">General options related to the reported concern. This is not a prescription.</p>
        ${items.map((item) => `
          <article class="medication-guidance-item mb-3">
            <h6>${escapeHTML(item.name)}</h6>
            ${item.purpose ? `<p><strong>Common use:</strong> ${escapeHTML(item.purpose)}</p>` : ""}
            ${item.pros.length ? `<p class="mb-1"><strong>Potential benefits:</strong></p><ul>${item.pros.map((v) => `<li>${escapeHTML(v)}</li>`).join("")}</ul>` : ""}
            ${item.cons.length ? `<p class="mb-1"><strong>Possible risks / side effects:</strong></p><ul>${item.cons.map((v) => `<li>${escapeHTML(v)}</li>`).join("")}</ul>` : ""}
            <p><strong>Timing:</strong> ${escapeHTML(item.timing)}</p>
            <p><strong>Precautions:</strong> ${escapeHTML(item.caution)}</p>
            <p class="small text-muted mb-0"><strong>Information status:</strong> ${escapeHTML(item.source)}</p>
          </article>
        `).join("")}
        <p class="small text-danger mb-0"><strong>Safety disclaimer:</strong> Do not start, stop, combine, or change a medicine or dose based only on this AI output. Confirm suitability and exact dose/timing with a qualified clinician or pharmacist, especially for children, pregnancy, chronic illness, allergies, or other medicines.</p>
      </section>
    `;
  };

  const show = (id) => $(id)?.classList.remove("d-none");
  const hide = (id) => $(id)?.classList.add("d-none");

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
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options
    });

    const contentType = response.headers.get("content-type") || "";

    let data = {};

    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = {
          error: "The server returned invalid JSON."
        };
      }
    } else {
      const responseText = await response.text();

      data = {
        error: responseText || "The server returned an invalid response."
      };
    }

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.message ||
        `Request failed (${response.status}).`
      );
    }

    return data;
  }

  const setButtonLoading = (button, loading, loadingText, normalHTML) => {
    if (!button) return;

    button.disabled = loading;
    button.innerHTML = loading
      ? `
        <span class="spinner-border spinner-border-sm"
              aria-hidden="true"></span>
        ${escapeHTML(loadingText)}
      `
      : normalHTML;
  };

  const translateButtonHTML = `
    <i class="bi bi-translate"></i>
    Translate Report
  `;

  const resetTranslateButton = () => {
    setButtonLoading($("translatePredictionBtn"), false, "", translateButtonHTML);
  };

  const formatDate = () => new Date().toLocaleString();

  let latestReportCard = {
    kind: "",
    title: "",
    body: "",
    date: ""
  };

  let activeImageObjectURL = null;

  // Prevent outdated symptom requests from restoring cleared results.
  let symptomRequestId = 0;
  // Store the latest English prediction for translation.
  let latestPredictionData = null;
  let latestSymptomPayload = null;
  let translationRequestId = 0;
  let reportTranslationData = null;
  let imageTranslationData = null;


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

    document.querySelectorAll("main [data-view]").forEach((element) => {
      const availableViews = (element.dataset.view || "")
        .split(/\s+/)
        .filter(Boolean);

      element.classList.toggle(
        "view-hidden",
        !availableViews.includes(activeView)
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

  // Close mobile sidebar when clicking outside it.
  document.addEventListener("click", (event) => {
    const sidebar = $("sidebar");
    const toggle = $("menuToggle");

    if (!sidebar || !sidebar.classList.contains("open")) return;

    if (
      !sidebar.contains(event.target) &&
      !toggle?.contains(event.target)
    ) {
      sidebar.classList.remove("open");
    }
  });


  // =========================================================
  // 4. LIGHT THEME ONLY
  // =========================================================
  // Dark mode intentionally disabled.

  document.body.classList.remove("dark-mode");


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

  function closeDiseaseSearch() {
    hide("diseaseSearchResults");
  }

  on("globalSearch", "keydown", async (event) => {
    if (event.key !== "Enter") return;

    const query = event.target.value.trim();

    if (!query) {
      toast("Enter a disease name or health topic to search.");
      return;
    }

    const normalized = query.toLowerCase();

    const mapping = [
      ["departments-section", ["department", "pathway"]],
      ["symptom-section", ["symptom", "prediction"]],
      ["pdf-section", ["report", "pdf", "document"]],
      [
        "image-section",
        ["image analysis", "scan analysis", "x-ray tool", "mri tool"]
      ],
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
      toast("Disease search panel is unavailable.");
      return;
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

      const image = data.thumbnail || data.image?.url || "";

      panel.innerHTML = `
        <div class="disease-result-head">
          <div>
            <span class="section-kicker">PUBLIC HEALTH REFERENCE</span>

            <h2>${escapeHTML(data.title || "Search result")}</h2>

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
                    alt="Illustrative image related to ${escapeHTML(data.title || "health topic")}"
                    loading="lazy"
                    onerror="
                      this.onerror=null;
                      this.closest('figure')?.classList.add('image-unavailable');
                      this.remove();
                    "
                  >

                  <figcaption>
                    Illustrative image, not a diagnostic reference.
                  </figcaption>
                </figure>
              `
              : ""
          }

          <div class="disease-result-copy">
            <p>${escapeHTML(data.extract || "No description available.")}</p>

            <p class="disease-disclaimer">
              <i class="bi bi-shield-exclamation"></i>
              ${escapeHTML(data.notice || "For educational purposes only.")}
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

      on("closeDiseaseSearch", "click", closeDiseaseSearch);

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

      on("closeDiseaseSearch", "click", closeDiseaseSearch);
    }
  });


  // =========================================================
  // 7. HEALTH HISTORY
  // =========================================================

  function renderHistory(rows) {
    const body = $("historyBody");

    if (!body) return;

    if (!Array.isArray(rows) || rows.length === 0) {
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

      setText("metricAnalyses", data.analyses ?? 0);
      setText("metricReports", data.reports ?? 0);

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
      placeholder:
        "Describe symptoms, when they began, and what makes them better or worse.",
      accent: "blue",
      icon: "bi-clipboard2-pulse",
      extra: "What changed recently?",
      extraPlaceholder:
        "Recent illness, travel, food, sleep, or exposure (optional)"
    },

    cardiology: {
      title: "Heart & circulation",
      placeholder:
        "Describe palpitations, dizziness, swelling, or known blood-pressure concerns.",
      accent: "red",
      icon: "bi-heart-pulse",
      extra: "Relevant measurements (optional)",
      extraPlaceholder:
        "Blood pressure or pulse, if already measured"
    },

    diabetes: {
      title: "Diabetes & metabolism",
      placeholder:
        "Describe thirst, frequent urination, fatigue, shakiness, or measured glucose results.",
      accent: "amber",
      icon: "bi-droplet-half",
      extra: "Glucose measurements (optional)",
      extraPlaceholder:
        "Enter an existing measurement and unit"
    },

    respiratory: {
      title: "Respiratory health",
      placeholder:
        "Describe cough, fever, wheezing, congestion, and breathing changes.",
      accent: "teal",
      icon: "bi-lungs",
      extra: "Exposure or temperature (optional)",
      extraPlaceholder:
        "Temperature, known exposure, or existing oxygen reading"
    },

    neurology: {
      title: "Brain & nerves",
      placeholder:
        "Describe headache, dizziness, tingling, weakness, or other neurological symptoms.",
      accent: "violet",
      icon: "bi-activity",
      extra: "Onset pattern (optional)",
      extraPlaceholder: "Sudden or gradual onset"
    },

    skin: {
      title: "Skin health",
      placeholder:
        "Describe location, appearance, itch or pain, duration, and new exposures.",
      accent: "pink",
      icon: "bi-bandaid",
      extra: "Skin concern context (optional)",
      extraPlaceholder:
        "Location, recent products, or exposure"
    },

    digestive: {
      title: "Digestive health",
      placeholder:
        "Describe abdominal discomfort, nausea, bowel changes, reflux, or food-related patterns.",
      accent: "green",
      icon: "bi-emoji-smile",
      extra: "Food / hydration context (optional)",
      extraPlaceholder:
        "Any pattern noticed with food or hydration"
    },

    urinary: {
      title: "Urinary health",
      placeholder:
        "Describe urinary discomfort, frequency, urine changes, fever, or flank pain.",
      accent: "indigo",
      icon: "bi-water",
      extra: "Relevant context (optional)",
      extraPlaceholder:
        "Fluid changes or symptom timeline"
    },

    "women-health": {
      title: "Women's health",
      placeholder:
        "Describe the concern, timing, and relevant symptoms. Avoid identifying details.",
      accent: "rose",
      icon: "bi-person-hearts",
      extra: "Timing context (optional)",
      extraPlaceholder:
        "Cycle timing or other relevant context, if comfortable"
    }
  };

  function selectDepartment(card, open = true) {
    if (!card) return;

    const key = card.dataset.department;
    const info = departmentData[key] || departmentData.general;

    document.querySelectorAll(".department-card").forEach((item) => {
      item.classList.toggle("active", item === card);
    });

    if ($("departmentKey")) {
      $("departmentKey").value = key;
    }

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
          name="department_extra"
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

    if (open) {
      activateView("symptom-section");
    }
  }

  document.querySelectorAll(".department-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectDepartment(card, true);
    });
  });

  selectDepartment(
    document.querySelector(
      '.department-card[data-department="general"]'
    ),
    false
  );

  activateView("overview");


  // =========================================================
  // 9. DOWNLOAD BUTTON VISIBILITY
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

  function hideAllDownloadButtons() {
    [
      "downloadSymptomCard",
      "downloadReportCard",
      "downloadImageCard"
    ].forEach(hide);
  }


  // =========================================================
  // 10. SYMPTOM ANALYSIS
  // =========================================================

  on("symptomForm", "submit", async (event) => {
    event.preventDefault();

    // Identify this specific prediction request.
    const currentRequestId = ++symptomRequestId;
    // Reset previous translation when a new prediction starts.
    latestPredictionData = null;
    latestSymptomPayload = null;
    translationRequestId++;
    hide("predictionTranslationControls");
    hide("translatedPredictionResult");
    if ($("translatedPredictionResult")) $("translatedPredictionResult").innerHTML = "";
    resetTranslateButton();

    hide("predictionTranslationControls");
    hide("translatedPredictionResult");

    if ($("translatedPredictionResult")) {
        $("translatedPredictionResult").innerHTML = "";
    }

    const button = $("predictBtn");
    const result = $("predictionResult");
    const symptomInput = $("symptoms");

    if (!button || !result || !symptomInput) return;

    const symptoms = symptomInput.value.trim();

    const context = [
      ...document.querySelectorAll('input[name="context"]:checked')
    ].map((element) => element.value);

    const extra = $("departmentExtra")?.value.trim() || "";

    if (symptoms.length < 8) {
      toast("Please describe symptoms in a little more detail.");
      symptomInput.focus();
      return;
    }

    const normalButtonHTML = `
      <i class="bi bi-stars"></i>
      Explore possible conditions
    `;

    setButtonLoading(
      button,
      true,
      "Reviewing symptoms...",
      normalButtonHTML
    );

    show("predictionResult");

    result.innerHTML = `
      <div class="loading-line">
        <span class="spinner-border spinner-border-sm"></span>
        Reviewing your information...
      </div>
    `;

    try {
      latestSymptomPayload = {
        symptoms: symptoms + (
          extra ? ` Additional context: ${extra}` : ""
        ),
        severity: $("severity")?.value || "",
        duration: $("duration")?.value || "",
        context,
        department: $("departmentKey")?.value || "general"
      };

      const data = await requestJSON("/api/predict-symptoms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(latestSymptomPayload)
      });

      // Ignore response if the form was cleared or a newer request started.
      if (currentRequestId !== symptomRequestId) return;
      // Keep the original English prediction unchanged.
      latestPredictionData = data;

      show("predictionTranslationControls");
      hide("translatedPredictionResult");

      if ($("translatedPredictionResult")) {
          $("translatedPredictionResult").innerHTML = "";
      }

      const possibleItems = Array.isArray(data.possible_causes) && data.possible_causes.length
        ? data.possible_causes
        : (Array.isArray(data.results) ? data.results : []);

      const possibleCauses = possibleItems
        .map((item) => {
          const label = typeof item === "string" ? item : item?.label;
          return label ? `<li>${escapeHTML(label)}</li>` : "";
        })
        .filter(Boolean)
        .join("");

      const selfCare = (Array.isArray(data.self_care)
        ? data.self_care
        : [])
        .map((item) => `<li>${escapeHTML(item)}</li>`)
        .join("");

      const questions = Array.isArray(data.follow_up_questions)
        ? data.follow_up_questions.slice(0, 3)
        : [];
      const medicationGuidance = getMedicationGuidance(data);
      const medicationHTML = renderMedicationGuidance(medicationGuidance);

      const followUpHTML = questions.length
        ? `
          <section class="followup-panel" aria-label="Follow-up questions">
            <h5><i class="bi bi-chat-square-text"></i> Follow-up questions</h5>
            <p class="followup-intro">
              Please answer these questions together. Submit once for your final analysis.
            </p>

            <form id="followupCombinedForm">
              ${questions.map((question, index) => {
                const questionText = typeof question === "string"
                  ? question
                  : (question?.question || question?.label || "");

                return `
                  <div class="mb-3">
                    <label class="followup-question" for="followupAnswer${index}">
                      ${index + 1}. ${escapeHTML(questionText)}
                    </label>
                    <textarea
                      id="followupAnswer${index}"
                      class="form-control custom-input"
                      rows="2"
                      maxlength="1200"
                      data-question="${escapeHTML(questionText)}"
                      required
                      placeholder="Write your answer..."
                    ></textarea>
                  </div>
                `;
              }).join("")}

              <button type="submit" id="followupCombinedBtn"
                class="btn-secondary-action">
                <i class="bi bi-send"></i> Submit All Answers
              </button>

              <div id="followupCombinedResponse"
                class="followup-response d-none"
                aria-live="polite"></div>
            </form>
          </section>
        `
        : "";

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
          possibleCauses
            ? `
              <h5>Possible explanations to discuss with a clinician</h5>
              <ul>${possibleCauses}</ul>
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
          Array.isArray(data.future_precautions) && data.future_precautions.length
            ? `<h5>Future precautions</h5><ul>${data.future_precautions.map(item => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
            : ""
        }

        ${medicationHTML}

        ${followUpHTML}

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
          ${escapeHTML(
            data.notice ||
            "This information is educational and is not a medical diagnosis."
          )}
        </p>
      `;

      const reportItems = Array.isArray(data.possible_causes) && data.possible_causes.length
        ? data.possible_causes
        : (Array.isArray(data.results) ? data.results : []);

      const possibleLabels = reportItems
        .map((item) => typeof item === "string" ? item : item?.label)
        .filter(Boolean);

      const departmentTitle =
        departmentData[$("departmentKey")?.value]?.title ||
        "General health";

      latestReportCard = {
        kind: "Symptom exploration",
        title: `${departmentTitle} — exploratory output`,
        body: [
          `Symptoms: ${symptoms}`,
          `Additional context: ${extra || "Not provided"}`,
          `Severity: ${$("severity")?.value || "Not provided"}`,
          `Duration: ${$("duration")?.value || "Not provided"}`,
          `Possible explanations: ${possibleLabels.join(", ") || "Not returned"}`,
          `Explanation: ${data.explanation || "Not available"}`,
          `Self-care: ${(data.self_care || []).join(", ")}`,
          `When to seek care: ${data.seek_care || "Not specified"}`,
          `Notice: ${data.notice || ""}`
        ].join("\n"),
        date: data.report_meta?.generated_at || formatDate(),
        meta: data.report_meta || {},
        recommendations: data.recommendations || data.self_care || [],
        futurePrecautions: data.future_precautions || [],
        medicationGuidance
      };

      showDownloadButton("downloadSymptomCard");
      loadHistory();

    } catch (error) {
      // Do not show errors from an outdated request.
      if (currentRequestId !== symptomRequestId) return;

      result.innerHTML = `
        <h3>
          <i class="bi bi-exclamation-circle"></i>
          Analysis not completed
        </h3>

        <p>${escapeHTML(error.message)}</p>

        <p class="mb-0 text-muted">
          Check the Flask server, API configuration and provider availability.
        </p>
      `;

      hide("downloadSymptomCard");
      toast(error.message);

    } finally {
      // Only the latest request can change the button state.
      if (currentRequestId === symptomRequestId) {
        setButtonLoading(
          button,
          false,
          "",
          normalButtonHTML
        );
      }
    }
  });



  // =========================================================
  // SHARED TRANSLATION FOR SYMPTOM, REPORT AND IMAGE OUTPUTS
  // =========================================================

  function renderTranslatedReport(translated) {
    const makeList = (items) => {
      if (!Array.isArray(items)) return "";
      return items.map((item) => {
        const value = typeof item === "string" ? item : item?.label;
        return value ? `<li>${escapeHTML(value)}</li>` : "";
      }).filter(Boolean).join("");
    };
    const causes = makeList(
      Array.isArray(translated.possible_causes) && translated.possible_causes.length
        ? translated.possible_causes : translated.results
    );
    const selfCare = makeList(translated.self_care);
    const questions = makeList(translated.follow_up_questions);
    return `
      <h3><i class="bi bi-translate"></i> ${escapeHTML(translated.headline || "Translated report")}</h3>
      ${translated.explanation ? `<p>${escapeHTML(translated.explanation)}</p>` : ""}
      ${translated.urgent ? `<div class="warning-text"><strong>Urgent:</strong> Seek immediate medical help if you may be in danger. Do not wait for an AI response.</div>` : ""}
      ${causes ? `<h5>Findings / possible explanations</h5><ul>${causes}</ul>` : ""}
      ${selfCare ? `<h5>General information / next steps</h5><ul>${selfCare}</ul>` : ""}
      ${questions ? `<h5>Translated follow-up questions</h5><ul>${questions}</ul>` : ""}
      ${translated.seek_care ? `<p><strong>When to seek medical care:</strong> ${escapeHTML(translated.seek_care)}</p>` : ""}
      <div class="translation-notice">${escapeHTML(translated.notice || "For information only; not a medical diagnosis.")}</div>`;
  }

  async function translateDashboardOutput({source, languageId, buttonId, outputId, label}) {
    const button = $(buttonId);
    const language = $(languageId)?.value;
    const output = $(outputId);
    if (!source || !button || !output) {
      toast("Complete an analysis before translating its result.");
      return;
    }
    if (!language) {
      toast("Please select a language.");
      return;
    }
    const requestId = ++translationRequestId;
    const originalButton = button.innerHTML;
    setButtonLoading(button, true, "Translating...", originalButton);
    show(outputId);
    output.innerHTML = `<div class="loading-line"><span class="spinner-border spinner-border-sm"></span> Translating ${escapeHTML(label)}...</div>`;
    try {
      const response = await requestJSON("/api/translate-prediction", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({language, prediction: source})
      });
      if (requestId !== translationRequestId) return;
      if (!response.translated || typeof response.translated !== "object") {
        throw new Error("The translation service returned an invalid response.");
      }
      output.innerHTML = renderTranslatedReport(response.translated);
    } catch (error) {
      if (requestId !== translationRequestId) return;
      output.innerHTML = `<p class="translation-error"><i class="bi bi-exclamation-circle"></i> Translation failed: ${escapeHTML(error.message)}</p><p class="text-muted mb-0">Your original English ${escapeHTML(label)} remains unchanged.</p>`;
      toast(error.message);
    } finally {
      if (requestId === translationRequestId) setButtonLoading(button, false, "", originalButton);
    }
  }

  on("translatePredictionBtn", "click", () => translateDashboardOutput({
    source: latestPredictionData, languageId: "predictionLanguage",
    buttonId: "translatePredictionBtn", outputId: "translatedPredictionResult",
    label: "prediction report"
  }));
  on("translateReportBtn", "click", () => translateDashboardOutput({
    source: reportTranslationData, languageId: "reportLanguage",
    buttonId: "translateReportBtn", outputId: "translatedReportResult",
    label: "medical report summary"
  }));
  on("translateImageBtn", "click", () => translateDashboardOutput({
    source: imageTranslationData, languageId: "imageLanguage",
    buttonId: "translateImageBtn", outputId: "translatedImageResult",
    label: "image analysis"
  }));

  // =========================================================
  // 11. CLEAR SYMPTOM FORM
  // =========================================================

  on("clearSymptom", "click", () => {

    // Invalidate any pending prediction request.
    symptomRequestId++;

    const form = $("symptomForm");
    const result = $("predictionResult");
    const button = $("predictBtn");

    // Reset all form inputs.
    form?.reset();

    // Clear dynamically generated department input.
    const departmentExtra = $("departmentExtra");

    if (departmentExtra) {
      departmentExtra.value = "";
    }

    // Clear and hide prediction output.
    if (result) {
      result.innerHTML = "";
      hide("predictionResult");
    }

    // Restore prediction button.
    setButtonLoading(
      button,
      false,
      "",
      `
        <i class="bi bi-stars"></i>
        Explore possible conditions
      `
    );

    // Hide prediction PDF download button.
    hide("downloadSymptomCard");

    // Reset department to General Health.
    const generalCard = document.querySelector(
      '.department-card[data-department="general"]'
    );

    if (generalCard) {
      selectDepartment(generalCard, false);
    }
    // Reset translation data and controls.
    latestPredictionData = null;
    translationRequestId++;
    resetTranslateButton();

    hide("predictionTranslationControls");
    hide("translatedPredictionResult");

    if ($("translatedPredictionResult")) {
      $("translatedPredictionResult").innerHTML = "";
    }

    if ($("predictionLanguage")) {
      $("predictionLanguage").value = "en";
    }
    // Clear previous prediction report data.
    latestReportCard = {
      kind: "",
      title: "",
      body: "",
      date: ""
    };

    toast("Prediction form and results cleared.");
  });


  // =========================================================
  // 12. REPORT UPLOAD
  // =========================================================

  const reportInput = $("reportFile");
  const reportDrop = $("reportDrop");

  reportDrop?.addEventListener("dragover", (event) => {
    event.preventDefault();
    reportDrop.classList.add("dragging");
  });

  reportDrop?.addEventListener("dragleave", (event) => {
    if (!reportDrop.contains(event.relatedTarget)) {
      reportDrop.classList.remove("dragging");
    }
  });

  reportDrop?.addEventListener("drop", (event) => {
    event.preventDefault();
    reportDrop.classList.remove("dragging");

    const files = event.dataTransfer?.files;

    if (!files?.length || !reportInput) return;

    try {
      const transfer = new DataTransfer();
      transfer.items.add(files[0]);
      reportInput.files = transfer.files;

      reportInput.dispatchEvent(
        new Event("change", { bubbles: true })
      );
    } catch (error) {
      console.warn("File selection failed:", error);
      toast("Unable to attach the dropped file. Please browse for it.");
    }
  });

  on("reportFile", "change", () => {
    const file = reportInput?.files?.[0];

    if (!file) return;

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["pdf", "txt"].includes(extension)) {
      reportInput.value = "";
      toast("Only PDF and TXT reports are supported.");
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      reportInput.value = "";
      toast("Maximum report size is 8 MB.");
      return;
    }

    setText("reportFileName", file.name);
  });

  on("reportForm", "submit", async (event) => {
    event.preventDefault();

    const file = reportInput?.files?.[0];

    if (!file) {
      toast("Choose a PDF or TXT report first.");
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast("Maximum report size is 8 MB.");
      return;
    }

    const button = $("reportBtn");
    const result = $("reportResult");

    if (!button || !result) return;

    const normalButtonHTML = `
      <i class="bi bi-file-earmark-text"></i>
      Summarize report
    `;

    setButtonLoading(
      button,
      true,
      "Reviewing report...",
      normalButtonHTML
    );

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
          ${escapeHTML(
            data.notice || "This summary is informational only."
          )}
        </p>
      `;

      reportTranslationData = {
        headline: "Medical report summary",
        urgent: false,
        explanation: data.summary || "No summary returned.",
        possible_causes: [], results: [], self_care: [],
        follow_up_questions: [], seek_care: "",
        notice: data.notice || "This summary is informational only."
      };
      show("reportTranslationControls");
      hide("translatedReportResult");
      if ($("translatedReportResult")) $("translatedReportResult").innerHTML = "";

      latestReportCard = {
        kind: "Medical report summary",
        title: `Summary of ${file.name}`,
        body: [
          `Uploaded file: ${file.name}`,
          `AI summary: ${data.summary || ""}`,
          `Notice: ${data.notice || ""}`
        ].join("\n"),
        date: data.report_meta?.generated_at || formatDate(),
        meta: data.report_meta || {},
        recommendations: data.recommendations || [],
        futurePrecautions: data.future_precautions || []
      };

      showDownloadButton("downloadReportCard");
      loadHistory();

    } catch (error) {
      result.innerHTML = `
        <h3>Report not summarized</h3>

        <p>${escapeHTML(error.message)}</p>

        <p class="mb-0 text-muted">
          Check PDF text extraction, Flask server and API configuration.
        </p>
      `;

      hide("downloadReportCard");
      toast(error.message);

    } finally {
      setButtonLoading(
        button,
        false,
        "",
        normalButtonHTML
      );
    }
  });


  // =========================================================
  // 13. CLEAR REPORT
  // =========================================================

  on("clearReport", "click", () => {
    $("reportForm")?.reset();

    hide("reportResult");
    hide("reportTranslationControls");
    hide("translatedReportResult");
    reportTranslationData = null;
    if ($("translatedReportResult")) $("translatedReportResult").innerHTML = "";
    hide("downloadReportCard");

    setText("reportFileName", "");
    setText("reportResult", "");

    latestReportCard = {
      kind: "",
      title: "",
      body: "",
      date: ""
    };

    toast("Report form cleared.");
  });


  // =========================================================
  // 14. IMAGE PREVIEW
  // =========================================================

  function clearImagePreview() {
    const preview = $("imagePreview");

    if (activeImageObjectURL) {
      URL.revokeObjectURL(activeImageObjectURL);
      activeImageObjectURL = null;
    }

    if (preview) {
      preview.removeAttribute("src");
      preview.classList.add("d-none");
    }
  }

  on("imageFile", "change", () => {
    const file = $("imageFile")?.files?.[0];

    if (!file) {
      clearImagePreview();
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      $("imageFile").value = "";
      clearImagePreview();
      toast("Maximum image size is 8 MB.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      $("imageFile").value = "";
      clearImagePreview();
      toast("Choose a JPG, PNG, or WEBP image.");
      return;
    }

    clearImagePreview();

    const preview = $("imagePreview");

    if (preview) {
      activeImageObjectURL = URL.createObjectURL(file);
      preview.src = activeImageObjectURL;
      preview.classList.remove("d-none");
    }

    hide("imageMessage");
    hide("imageTranslationControls");
    hide("translatedImageResult");
    imageTranslationData = null;
    if ($("translatedImageResult")) $("translatedImageResult").innerHTML = "";
    hide("downloadImageCard");
  });


  // =========================================================
  // 15. IMAGE ANALYSIS
  // =========================================================

  on("analyzeImageBtn", "click", async () => {
    const file = $("imageFile")?.files?.[0];

    if (!file) {
      toast("Choose an image first.");
      return;
    }

    const scanType =
      document.querySelector('input[name="scanType"]:checked')?.value ||
      "skin-condition";

    const button = $("analyzeImageBtn");
    const output = $("imageMessage");

    if (!button || !output) return;

    const normalButtonHTML = `
      <i class="bi bi-stars"></i>
      Analyze image
    `;

    setButtonLoading(
      button,
      true,
      "Reviewing image...",
      normalButtonHTML
    );

    show("imageMessage");

    output.innerHTML = `
      <div class="loading-line">
        <span class="spinner-border spinner-border-sm"></span>
        Preparing image analysis...
      </div>
    `;

    const form = new FormData();
    form.append("file", file);
    form.append("scan_type", scanType);

    try {
      const data = await requestJSON("/api/analyze-image", {
        method: "POST",
        body: form
      });

      const results = (
        Array.isArray(data.results) ? data.results : []
      )
        .map((item) => {
          const label = typeof item === "string"
            ? item
            : item?.label || item?.description;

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
          ${escapeHTML(
            data.notice ||
            "Image analysis is informational only and cannot confirm a medical condition."
          )}
        </p>
      `;

      const labels = (
        Array.isArray(data.results) ? data.results : []
      )
        .map((item) =>
          typeof item === "string"
            ? item
            : item?.label || item?.description || ""
        )
        .filter(Boolean);

      imageTranslationData = {
        headline: `${data.scan_type || scanType} image analysis`,
        urgent: false,
        explanation: data.description || "No detailed description was returned.",
        possible_causes: labels, results: [], self_care: [],
        follow_up_questions: [], seek_care: "",
        notice: data.notice || "Image analysis is informational only and cannot confirm a medical condition."
      };
      show("imageTranslationControls");
      hide("translatedImageResult");
      if ($("translatedImageResult")) $("translatedImageResult").innerHTML = "";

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
        date: data.report_meta?.generated_at || formatDate(),
        meta: data.report_meta || {},
        recommendations: data.recommendations || [],
        futurePrecautions: data.future_precautions || []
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
      setButtonLoading(
        button,
        false,
        "",
        normalButtonHTML
      );
    }
  });


  // =========================================================
  // 16. CLEAR IMAGE
  // =========================================================

  on("clearImage", "click", () => {
    $("imageFile") && ($("imageFile").value = "");

    clearImagePreview();

    hide("imageMessage");
    hide("imageTranslationControls");
    hide("translatedImageResult");
    imageTranslationData = null;
    if ($("translatedImageResult")) $("translatedImageResult").innerHTML = "";
    hide("downloadImageCard");

    setText("imageMessage", "");

    latestReportCard = {
      kind: "",
      title: "",
      body: "",
      date: ""
    };

    toast("Image analysis form cleared.");
  });


  
// =========================================================
// 17. CHATBOT POPOVER
// =========================================================

const assistantSection = $("assistant-section");
const chatMount = $("chatMount");

if (assistantSection && chatMount) {

    // Remove dashboard navigation visibility restrictions.
    assistantSection.removeAttribute("data-view");

    assistantSection.classList.remove(
        "view-hidden",
        "d-none"
    );

    // Move chatbot into the floating popover.
    chatMount.appendChild(assistantSection);

    assistantSection.classList.add("chat-in-popover");
}


// ---------- Open Chat ----------

function openChat() {

    const popover = $("chatPopover");
    const launcher = $("chatLauncher");
    const input = $("chatMessage");

    if (!popover) return;

    popover.classList.remove("d-none");

    launcher?.classList.add("opened");

    launcher?.setAttribute("aria-expanded", "true");

    // Focus input after the popover becomes visible.
    requestAnimationFrame(() => {
        if (input) {
            input.disabled = false;
            input.removeAttribute("readonly");
            input.focus();
        }
    });
}


// ---------- Close Chat ----------

function closeChat() {

    hide("chatPopover");

    $("chatLauncher")?.classList.remove("opened");

    $("chatLauncher")?.setAttribute(
        "aria-expanded",
        "false"
    );
}


// ---------- Launcher Events ----------

on("chatLauncher", "click", () => {

    if ($("chatPopover")?.classList.contains("d-none")) {
        openChat();
    } else {
        closeChat();
    }

});


// ---------- Navigation Events ----------

on("chatNavLink", "click", (event) => {

    event.preventDefault();

    openChat();

    $("sidebar")?.classList.remove("open");

});


// ---------- Other Chat Controls ----------

on("assistantJump", "click", openChat);

on("closeChat", "click", closeChat);


  // =========================================================
  // 18. CHAT MESSAGE RENDERING
  // =========================================================

  function appendChat(role, message) {
    const messages = $("chatMessages");

    if (!messages) return null;

    const bubble = document.createElement("div");

    bubble.className =
      `chat-bubble ${
        role === "user" ? "user-bubble" : "assistant-bubble"
      }`;

    const avatar = document.createElement("span");
    avatar.className = "chat-avatar";

    const avatarIcon = document.createElement("i");

    avatarIcon.className = role === "user"
      ? "bi bi-person-fill"
      : "bi bi-stars";

    avatar.appendChild(avatarIcon);

    const content = document.createElement("div");

    const name = document.createElement("strong");

    name.textContent = role === "user"
      ? "You"
      : "HelpLine24/7 Assistant";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    content.append(name, paragraph);
    bubble.append(avatar, content);

    messages.appendChild(bubble);

    messages.scrollTop = messages.scrollHeight;

    return paragraph;
  }



  // =========================================================
  // COMBINED FOLLOW-UP SUBMISSION
  // =========================================================

  $("predictionResult")?.addEventListener("submit", async (event) => {
    const form = event.target.closest("#followupCombinedForm");
    if (!form) return;

    event.preventDefault();

    const button = $("followupCombinedBtn");
    const responseBox = $("followupCombinedResponse");
    const answerFields = [...form.querySelectorAll("textarea[data-question]")];

    if (!button || !responseBox || !answerFields.length) return;

    const answers = answerFields.map((field) => ({
      question: field.dataset.question || "",
      answer: field.value.trim()
    }));

    if (answers.some((item) => !item.answer)) {
      toast("Please answer all follow-up questions.");
      answerFields.find((field) => !field.value.trim())?.focus();
      return;
    }

    const originalHTML = button.innerHTML;
    button.disabled = true;
    answerFields.forEach((field) => { field.disabled = true; });

    setButtonLoading(button, true, "Analyzing answers...", originalHTML);

    responseBox.classList.remove("d-none");
    responseBox.innerHTML = `
      <div class="loading-line">
        <span class="spinner-border spinner-border-sm"></span>
        Preparing your final analysis...
      </div>
    `;

    try {
      const basePayload = latestSymptomPayload || {
        symptoms: $("symptoms")?.value.trim() || "",
        severity: $("severity")?.value || "",
        duration: $("duration")?.value || "",
        context: [...document.querySelectorAll('input[name="context"]:checked')]
          .map((element) => element.value),
        department: $("departmentKey")?.value || "general"
      };

      if (!basePayload.symptoms || basePayload.symptoms.trim().length < 8) {
        throw new Error("The original symptom description is missing. Please run the symptom analysis again.");
      }

      const data = await requestJSON("/api/predict-symptoms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...basePayload,
          follow_up_answers: answers
        })
      });

      // This is the final analysis; do not offer another follow-up round.
      data.follow_up_questions = [];
      latestPredictionData = data;

      const getLabels = (items) => (Array.isArray(items) ? items : [])
        .map((item) => typeof item === "string"
          ? item
          : (item?.label || item?.description || ""))
        .filter(Boolean);

      const causes = getLabels(data.possible_causes?.length
        ? data.possible_causes
        : data.results);
      const selfCareItems = getLabels(data.self_care);
      const futureItems = getLabels(data.future_precautions);
      const medicationGuidance = getMedicationGuidance(data);
      const medicationHTML = renderMedicationGuidance(medicationGuidance);

      responseBox.innerHTML = `
        <h5><i class="bi bi-check-circle"></i> Final analysis</h5>
        ${data.headline ? `<h6>${escapeHTML(data.headline)}</h6>` : ""}
        <p>${escapeHTML(data.explanation || "The final analysis has been completed.")}</p>

        ${
          causes.length
            ? `<strong>Possible explanations to discuss with a clinician</strong>
               <ul>${causes.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
            : ""
        }

        ${
          selfCareItems.length
            ? `<strong>Current suggestions</strong>
               <ul>${selfCareItems.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
            : ""
        }

        ${
          futureItems.length
            ? `<strong>Future precautions</strong>
               <ul>${futureItems.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
            : ""
        }

        ${medicationHTML}

        ${
          data.seek_care
            ? `<p><strong>When to seek medical care:</strong> ${escapeHTML(data.seek_care)}</p>`
            : ""
        }

        <p class="mb-0 text-muted">
          ${escapeHTML(data.notice || "This information is educational and is not a medical diagnosis.")}
        </p>
      `;

      // Refresh the report card with the final answer-aware analysis.
      const finalSymptoms = basePayload.symptoms;
      const finalDepartment = departmentData[basePayload.department]?.title || "General health";

      latestReportCard = {
        ...latestReportCard,
        kind: "Final symptom exploration",
        title: `${finalDepartment} — final exploratory report`,
        body: [
          `Symptoms and context: ${finalSymptoms}`,
          `Severity: ${basePayload.severity || "Not provided"}`,
          `Duration: ${basePayload.duration || "Not provided"}`,
          `Follow-up answers considered: ${answers.length}`,
          `Possible explanations: ${causes.join("; ") || "Not returned"}`,
          `Final explanation: ${data.explanation || "Not available"}`,
          `When to seek care: ${data.seek_care || "Not specified"}`,
          `Notice: ${data.notice || "Informational only; not a diagnosis."}`
        ].join("\n"),
        date: data.report_meta?.generated_at || formatDate(),
        meta: data.report_meta || latestReportCard.meta || {},
        recommendations: data.recommendations || selfCareItems,
        futurePrecautions: futureItems,
        medicationGuidance
      };

      showDownloadButton("downloadSymptomCard");
      loadHistory();

      // Lock the form only after the server successfully returns the final analysis.
      answerFields.forEach((field) => { field.disabled = true; });
      button.disabled = true;
      button.innerHTML = `<i class="bi bi-check-circle"></i> Submitted`;

    } catch (error) {
      answerFields.forEach((field) => { field.disabled = false; });
      button.disabled = false;
      setButtonLoading(button, false, "", originalHTML);
      responseBox.innerHTML = `
        <p class="translation-error">${escapeHTML(error.message)}</p>
      `;
      toast(error.message);
    }
  });

  // =========================================================
  // 19. CHAT SUBMISSION
  // =========================================================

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
        ]
          .filter(Boolean)
          .join("\n\n");
      }

      loadHistory();

    } catch (error) {
      if (pending) {
        pending.textContent =
          "The health information assistant is temporarily unavailable. " +
          error.message;
      }

    } finally {
      button.disabled = false;
      input.focus();

      const messages = $("chatMessages");

      if (messages) {
        messages.scrollTop = messages.scrollHeight;
      }
    }
  });


  // =========================================================
  // 20. CLEAR CHAT
  // =========================================================

  on("clearChat", "click", () => {
    const messages = $("chatMessages");

    if (!messages) return;

    messages.replaceChildren();

    appendChat(
      "assistant",
      "Hello! I'm your HelpLine24/7 health information assistant. You can describe your health concern in natural language. I can provide general information, but I cannot diagnose or prescribe medicines."
    );

    toast("Chat conversation cleared.");
  });


  // =========================================================
  // 21. PROFILE MENU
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

      $("profileButton")?.setAttribute(
        "aria-expanded",
        "false"
      );
    }
  });


  // =========================================================
  // 22. PROFILE EDIT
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
        if ($(id)) {
          $(id).value = data[key] || "";
        }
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

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      !profileModal?.classList.contains("d-none")
    ) {
      closeProfile();
    }
  });


  // =========================================================
  // 23. SAVE PROFILE
  // =========================================================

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

      setText(
        "profileFeedback",
        data.message || "Profile updated."
      );

      setText("profileNameTop", profile.name);

      setText(
        "profileInitial",
        profile.name?.slice(0, 1).toUpperCase()
      );

      setText("profileMenuName", profile.name);
      setText("profileMenuEmail", profile.email);

      document.querySelectorAll(".user-details strong").forEach((element) => {
        element.textContent = profile.name || "";
      });

      document.querySelectorAll(".user-avatar").forEach((element) => {
        element.textContent =
          profile.name?.slice(0, 1).toUpperCase() || "";
      });

      const welcome = document.querySelector(".welcome-row h1");

      if (welcome && profile.name) {
        welcome.replaceChildren(
          document.createTextNode(`Welcome back, ${profile.name} `)
        );

        const decoration = document.createElement("span");
        decoration.className = "wave";
        decoration.textContent = "✦";

        welcome.appendChild(decoration);
      }

      toast("Profile updated.");

      window.setTimeout(closeProfile, 900);

    } catch (error) {
      setText("profileFeedback", error.message);

    } finally {
      button.disabled = false;
    }
  });


  // =========================================================
  // 24. DOWNLOAD PDF CARE CARD
  // =========================================================

  function downloadCareCard() {
    if (!latestReportCard.body) {
      toast("Complete an analysis first to create a report card.");
      return;
    }

    if (!window.jspdf?.jsPDF) {
      toast("PDF library unavailable. Check your internet connection.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4" });

    const left = 17;
    const width = 176;
    const pageBottom = 278;
    let y = 19;

    const ensureSpace = (needed = 8) => {
      if (y + needed > pageBottom) {
        doc.addPage();
        y = 20;
      }
    };

    const addParagraph = (text, options = {}) => {
      const value = String(text ?? "").trim();
      if (!value) return;

      const fontSize = options.fontSize || 9;
      const lineHeight = options.lineHeight || 4.8;

      doc.setFont("helvetica", options.bold ? "bold" : "normal");
      doc.setFontSize(fontSize);
      doc.setTextColor(...(options.color || [48, 55, 72]));

      const lines = doc.splitTextToSize(value, width);
      lines.forEach((line) => {
        ensureSpace(lineHeight + 1);
        doc.text(line, left, y);
        y += lineHeight;
      });
    };

    const addSection = (heading, content) => {
      if (!content) return;
      ensureSpace(15);
      y += 3;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(37, 99, 235);
      doc.text(String(heading), left, y);
      y += 6;
      addParagraph(content, { fontSize: 9, lineHeight: 4.8 });
    };

    const addList = (heading, items) => {
      const values = (Array.isArray(items) ? items : [])
        .map((item) => typeof item === "string"
          ? item
          : (item?.label || item?.description || ""))
        .filter(Boolean);

      if (!values.length) return;

      ensureSpace(16);
      y += 3;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(37, 99, 235);
      doc.text(heading, left, y);
      y += 6;

      values.forEach((item) => {
        addParagraph(`- ${item}`, { fontSize: 9, lineHeight: 4.8 });
      });
    };

    const addMedicationSection = (items) => {
      if (!Array.isArray(items) || !items.length) return;
      ensureSpace(18);
      y += 3;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(37, 99, 235);
      doc.text("MEDICATION INFORMATION (NOT A PRESCRIPTION)", left, y);
      y += 6;

      items.forEach((item, index) => {
        ensureSpace(18);
        addParagraph(`${index + 1}. ${item.name || "Medication information"}`, { bold: true, fontSize: 9.5 });
        if (item.purpose) addParagraph(`Common use: ${item.purpose}`);
        if (item.pros?.length) addParagraph(`Potential benefits: ${item.pros.join("; ")}`);
        if (item.cons?.length) addParagraph(`Possible risks / side effects: ${item.cons.join("; ")}`);
        addParagraph(`Timing: ${item.timing || "Follow the product label or clinician's instructions; no individual schedule is provided."}`);
        if (item.caution) addParagraph(`Precautions: ${item.caution}`);
        if (item.source) addParagraph(`Information status: ${item.source}`, { fontSize: 8, color: [105, 112, 130] });
        y += 2;
      });

      addParagraph(
        "Safety disclaimer: Do not start, stop, combine, or change a medicine or dose based only on this AI output. Confirm suitability and exact dose/timing with a qualified clinician or pharmacist, especially for children, pregnancy, chronic illness, allergies, or other medicines.",
        { fontSize: 8, color: [125, 55, 55] }
      );
    };

    // Branded header.
    doc.setFillColor(37, 99, 235);
    doc.roundedRect(13, 11, 184, 25, 4, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("HelpLine 24/7", left, 21);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text("MediAssist AI | Personal Health Information Report", left, 29);

    y = 46;
    doc.setTextColor(30, 38, 62);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    const titleLines = doc.splitTextToSize(
      latestReportCard.title || latestReportCard.kind || "Health report",
      width
    );
    doc.text(titleLines, left, y);
    y += titleLines.length * 6 + 2;

    addParagraph(`Generated: ${latestReportCard.date || formatDate()}`, {
      fontSize: 8,
      color: [105, 112, 130]
    });

    // Patient / report metadata, only when supplied by the server.
    const meta = latestReportCard.meta || {};
    const patient = meta.patient || {};
    const identity = [
      meta.report_id ? `Report ID: ${meta.report_id}` : "",
      patient.name ? `Patient: ${patient.name}` : "",
      patient.email ? `Email: ${patient.email}` : "",
      meta.department ? `Department: ${meta.department}` : "",
      meta.filename ? `Uploaded file: ${meta.filename}` : ""
    ].filter(Boolean);

    if (identity.length) {
      addSection("PATIENT & REPORT INFORMATION", identity.join("\n"));
    }

    // Convert the saved report body into readable labelled sections.
    const rawLines = String(latestReportCard.body || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    rawLines.forEach((line) => {
      const separator = line.indexOf(":");
      if (separator > 0 && separator < 45) {
        addSection(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
      } else {
        addParagraph(line);
      }
    });

    addList("CURRENT RECOMMENDATIONS / GENERAL NEXT STEPS", latestReportCard.recommendations);
    addList("FUTURE PRECAUTIONS", latestReportCard.futurePrecautions);
    addMedicationSection(latestReportCard.medicationGuidance);

    // Keep a clinician-completed area; never generate medication instructions.
    ensureSpace(48);
    y += 7;
    doc.setDrawColor(220, 224, 236);
    doc.line(left, y, left + width, y);
    y += 8;

    addParagraph("CLINICIAN-CONFIRMED CARE PLAN / REQUIREMENTS", {
      bold: true,
      fontSize: 10
    });
    addParagraph(
      "Complete this section with a qualified clinician or pharmacist. This AI report does not prescribe medicines.",
      { fontSize: 8.5 }
    );

    [
      "Medicine / supply: __________________________________________",
      "Instructions from clinician: _________________________________",
      "Follow-up / tests: ___________________________________________"
    ].forEach((line) => {
      ensureSpace(10);
      addParagraph(line, { fontSize: 8.5 });
      y += 3;
    });

    ensureSpace(12);
    y += 3;
    addParagraph(
      "Emergency in India: call 112 or seek immediate professional care.",
      { bold: true, fontSize: 8, color: [125, 55, 55] }
    );
    addParagraph(
      "Disclaimer: This document is for general information only. It is not a medical diagnosis, prescription, or substitute for professional assessment.",
      { fontSize: 7.5, color: [115, 120, 132] }
    );

    doc.save(
      `HelpLine24-7-report-${new Date().toISOString().slice(0, 10)}.pdf`
    );
  }

  on("downloadSymptomCard", "click", downloadCareCard);
  on("downloadReportCard", "click", downloadCareCard);
  on("downloadImageCard", "click", downloadCareCard);


  // =========================================================
  // 25. INITIALIZE DASHBOARD
  // =========================================================
  // Internal model-status endpoint intentionally not called.
  // Normal users do not need to see model configuration details.

  loadHistory();

})();
