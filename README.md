# HelpLine 24/7 / MediAssist AI

A Flask-based educational health-information prototype. The application provides account authentication, a focused dashboard, conversational symptom information, medical-report summarization, non-diagnostic image descriptions, a health-information chatbot, disease-topic lookup, editable profile details, and activity history.

> **Important:** MediAssist AI is an educational prototype, not a medical device or a substitute for a qualified healthcare professional. It does not provide a diagnosis, prescribe medication, or replace emergency care.

## Features

- **Authentication:** account registration, login, password hashing, session-based access, and logout.
- **Symptom information:** accepts natural-language descriptions, including Bengali, Banglish, English, mixed-language, and informal wording. Gemini returns cautious educational information and follow-up questions.
- **Medical report summary:** extracts selectable text from PDF and TXT files and asks Gemini to explain the report in simple language. Scanned PDFs are not OCR-processed.
- **Image description:** sends supported JPG, PNG, or WEBP images to Gemini for cautious, non-diagnostic visible-content descriptions. It must not be used to interpret X-rays, MRI scans, skin conditions, or detect/exclude disease.
- **AI chatbot:** conversational general health information through Gemini.
- **Disease-topic search:** retrieves public article summaries from Wikipedia and, when available, illustrative images from Wikimedia Commons.
- **Profile and activity history:** stores editable profile fields and a user's recent analysis activity in SQLite.
- **Health check:** `/health` returns a basic application status response.

The dashboard may present department-specific intake pathways. These are user-interface pathways, not clinically validated specialty triage tools.

## Technology stack

- Python and Flask
- SQLite
- Google Gemini API (REST `generateContent` endpoint)
- Requests
- PyMuPDF for selectable PDF text extraction
- Gunicorn for production serving

## Project structure

The application expects the Flask templates and static assets to be arranged in the usual Flask directories:

```text
mediassist_ai_auth/
├── app.py
├── requirements.txt
├── README.md
├── templates/
│   ├── index.html
│   ├── auth.html
│   ├── dashboard.html
│   └── forgot_password.html
├── static/
│   ├── css/
│   ├── js/
│   └── images/
└── mediassist.db          # created automatically at runtime
```

Adjust the tree if your actual filenames or folders differ.

## Run locally on macOS / zsh

1. Open Terminal and move into the project folder:

```bash
cd mediassist_ai_auth
```

2. Create and activate a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

3. Install dependencies:

```bash
pip install -r requirements.txt
```

4. Set the environment variables in the same terminal. Replace the example values with your own secrets:

```bash
export SECRET_KEY='replace-with-a-long-random-secret'
export GOOGLE_API_KEY='your_google_gemini_api_key'
export GEMINI_MODEL='gemini-3.5-flash-lite'
```

`GOOGLE_API_KEY` is required for Gemini-powered features. `SECRET_KEY` should be a long, random value. Do not put either secret in HTML, JavaScript, README files, or source control.

5. Start Flask:

```bash
python app.py
```

6. Open [http://127.0.0.1:5000](http://127.0.0.1:5000), create an account, and sign in.

The application creates its SQLite database automatically. By default, it is stored as `mediassist.db` beside `app.py`. To use another location, set `DATABASE_PATH` before starting the app:

```bash
export DATABASE_PATH="$PWD/data/mediassist.db"
```

The parent directory is created automatically.

## Gemini API configuration

The backend calls Google's Gemini REST API from the Flask server. The API key is read from `GOOGLE_API_KEY` and is never intentionally sent to browser JavaScript.

Optional model override:

```bash
export GEMINI_MODEL='your-supported-gemini-model-id'
```

The default configured model is `gemini-3.5-flash-lite`. Model availability, account access, quotas, regional availability, and API behavior can change. A configured key does not guarantee that every request will succeed. Check the current Google AI documentation and verify the chosen model with a real API request before deployment.

Implemented Gemini-backed endpoints:

- `POST /api/predict-symptoms`
- `POST /api/summarize-report`
- `POST /api/analyze-image`
- `POST /api/chat`
- `GET /api/model-status`

Other application endpoints include:

- `GET /api/profile` and `POST /api/profile`
- `GET /api/health-summary`
- `GET /api/disease-search?q=...`
- `GET /health`

Most `/api/*` endpoints require an authenticated session.

## Deploy on Render

1. Push the project to a private or public GitHub repository. Confirm that `.env`, API keys, local databases, and `.venv` are excluded from Git.
2. Create a **Web Service** in Render and connect the repository.
3. Configure:

   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `gunicorn app:app`

4. Add these environment variables in the Render service settings:

   - `SECRET_KEY` — a strong, randomly generated secret.
   - `GOOGLE_API_KEY` — your Gemini API key.
   - `GEMINI_MODEL` — optional; defaults to `gemini-3.5-flash-lite`.
   - `DATABASE_PATH` — for example `/var/data/mediassist.db` if a persistent disk is mounted at `/var/data`.

5. If using SQLite, attach and mount a Render persistent disk at `/var/data`, then set `DATABASE_PATH=/var/data/mediassist.db`. Without persistent storage, local SQLite data may not survive service replacement or redeployment. For a larger production application, use a managed database instead.
6. Deploy and test registration, login, each API feature, file uploads, and history on the live URL.

The application refuses to start on Render if the default development `SECRET_KEY` is still in use. Set a strong secret before deployment. Use HTTPS and production-grade security controls.

## Git safety

Create a `.gitignore` file containing at least:

```gitignore
.venv/
__pycache__/
*.py[cod]
.env
.env.*
!.env.example
*.db
*.sqlite
*.sqlite3
.DS_Store
```

Never commit `GOOGLE_API_KEY`, `SECRET_KEY`, user databases, uploaded medical records, or other private data. If a key is accidentally committed, revoke/rotate it immediately; deleting it in a later commit does not make the exposed key safe.

## Medical, privacy, and security limitations

- AI-generated output may be incomplete or incorrect. It is general educational information, not a diagnosis or treatment plan.
- Do not use image descriptions to diagnose, rule out, or screen for disease. A qualified clinician or radiologist must interpret medical images in clinical context.
- The symptom keyword check is a conservative warning aid, not a validated emergency triage system. If someone has severe or urgent symptoms, seek immediate professional care. In India, call **112** for emergencies; the application does not dispatch emergency help.
- Report extraction supports selectable PDF text and TXT files. Scanned PDFs need OCR, which is not included.
- Uploaded report text and images are sent to Google's Gemini API for processing. Do not upload identifiable or sensitive health records unless you have the authority and appropriate consent and privacy safeguards.
- Before real-world use, implement and review CSRF protection, rate limiting, strict input and upload validation, access controls, privacy notices, retention/deletion policies, logging without sensitive data, monitoring, and backups.
- This prototype should not be used for patient-care decisions without clinical, privacy, security, and regulatory review.

## Current scope and known limitations

- Password-reset email delivery is not configured; the current route displays an informational message.
- Google and GitHub OAuth sign-in are not configured; their routes explain that OAuth setup is required.
- SQLite is suitable for local development and a small prototype. Production persistence must be configured explicitly.
- The `/health` endpoint is a basic process/application check; it does not verify Gemini connectivity or database readiness.

## License and third-party content

Add a project license before redistributing the repository. Disease-topic summaries and illustrative media are retrieved from Wikipedia and Wikimedia Commons; follow the relevant source and image licenses and attribution requirements when redistributing them.
