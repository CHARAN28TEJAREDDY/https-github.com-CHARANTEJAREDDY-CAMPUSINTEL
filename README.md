# CampusIntel — Higher Education Institutional Intelligence & Placement Platform

CampusIntel is a full-stack institutional intelligence, placement analytics, and university partnership SaaS platform built for higher education state directorates, university placement mission coordinators, and academic training organizations.

---

## 🌟 Key Features

- **19 Audited Engineering Campuses (Set 1 & Set 2)**:
  - Organized into **Set 1 (10 Colleges)** and **Set 2 (9 Colleges)** with instant view filtering (`Both Sets | Set 1 | Set 2`).
  - Zero fabricated metrics: all placement conversions, CTC packages, intake numbers, and accreditation records originate from verified institutional disclosures. Missing data points display `Not Available in Source`.

- **Multi-Year Institutional PDF Dossiers (2021–2025)**:
  - 20 complete institutional reports and dossiers indexed in `public/assets/aistudio/`.
  - Verified contact directory extracted from source dossiers (placement directors, TPOs, phone numbers, verified emails, and official portal links).

- **Placement Analytics & Statistical Diagnostics**:
  - Longitudinal branch-wise placement conversion rates (2022–2026).
  - Mathematical metrics: Mean placement rate ($\mu_R$), standard deviation ($\sigma_R$), placement gap ($\Delta_R = 100\% - \mu_R$), and mean-median package skew ratio.
  - Head-to-head institutional comparison with coping-up indicators and curriculum readiness.

- **Branch-Specific Opportunity Scoring**:
  - Computed from college intake, branch placement gaps, and CTC disparity.
  - Gap-aligned program recommendations: VLSI & Embedded Linux for ECE/EEE, Cloud & Full Stack for CSE/IT, Neo-PAT and Aptitude bootcamps for core mobility.

- **Two-Way Outreach Studio**:
  - Auto-loads verified PDF contacts per institution.
  - Generates tailored outreach drafts across **Gmail**, **WhatsApp**, and **Phone Scripts**.
  - Full two-way tracking: log inbound replies or outbound responses with pipeline stage synchronization.

- **Proposal Studio**:
  - 18-point comprehensive campus training partnership proposal generator.
  - Export to structured **PDF** and **DOCX** formats with institutional metadata and commercial placeholders.

- **Profile, Accessibility & Themes**:
  - Streamlined Google Sign-In and direct Email Sign-In with pre-filled institutional officer onboarding defaults.
  - **Default** and **Light** themes.
  - Full accessibility suite: text scale adjustments, high contrast mode, reduced motion, and ARIA live announcements.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide Icons, Recharts |
| **Backend** | Express 4, Node.js, `tsx` |
| **Database** | SQLite via `better-sqlite3` (auto-seeded on first run) |
| **Cloud Services** | Firebase Authentication & Firestore (optional live sync) |
| **AI & Search** | Google Gen AI SDK (`@google/genai` — Gemini 4 Hydrogen, Gemini 4 Neon, Gemini 3.1 Flash Lite) |
| **Maps** | `@vis.gl/react-google-maps` (Google Maps Platform) |
| **Export Engines** | `jspdf`, `jspdf-autotable`, `docx` |

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js**: v20 or v22+
- **npm** or **bun**

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/campusintel.git
cd campusintel

# Install dependencies
npm install
```

### 3. Environment Setup
Copy the sample environment file:
```bash
cp .env.example .env
```

Configure your environment variables in `.env`:
```env
# Required for AI research & draft synthesis
GEMINI_API_KEY="your-gemini-api-key"

# Optional: Google Maps Platform API key (for interactive campus maps)
VITE_GOOGLE_MAPS_API_KEY="your-google-maps-api-key"

# Optional: Live search providers
TAVILY_API_KEY=""
GOOGLE_CSE_API_KEY=""
GOOGLE_CSE_CX=""
PERPLEXITY_API_KEY=""
GROQ_API_KEY=""
BRAVE_SEARCH_API_KEY=""
```

### 4. Running the Development Server
```bash
npm run dev
```
The server will start on `http://localhost:3000`. On first launch, SQLite automatically initializes and seeds the institutional dataset from `server/seed.ts` and indexes local PDFs.

### 5. Production Build
```bash
# Build the client application
npm run build

# Start the full-stack server in production mode
npm start
```

---

## 📦 Pushing to GitHub

To push this project to a new repository on GitHub:

```bash
# 1. Initialize git (if not already done)
git init
git branch -M main

# 2. Stage all project files
git add .

# 3. Create initial commit
git commit -m "feat: initial commit of CampusIntel institutional intelligence platform"

# 4. Link your GitHub remote repository
# Replace YOUR_USERNAME and YOUR_REPO with your actual GitHub username and repository name
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git

# 5. Push to GitHub
git push -u origin main
```

---

## 🔒 Firebase Authentication on Custom Domains

If you deploy this app on a custom domain (e.g. Vercel, Render, Railway, or Cloud Run):
1. Open the [Firebase Console](https://console.firebase.google.com/).
2. Select project **`eng-list-vf900`** (or your own configured project).
3. Navigate to **Authentication** &rarr; **Settings** &rarr; **Authorized domains**.
4. Add your hosting domain (e.g., `your-app.vercel.app` or `campusintel.yourdomain.com`).
5. *Note*: Even before adding your domain, users can immediately sign in using the **Email Sign-In** fallback option directly on the login screen.

---

## 📄 License
Apache-2.0
