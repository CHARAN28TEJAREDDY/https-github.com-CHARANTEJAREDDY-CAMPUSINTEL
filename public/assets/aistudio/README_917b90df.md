# CampusIntel — Institutional Intelligence, Proposal Generation & Partnership Outreach

CampusIntel is an enterprise B2B SaaS platform built for EdTech companies, skill-training organizations, and corporate campus teams targeting Indian engineering institutions.

## Core Capabilities

- **Instant Discovery & Autocomplete (`/`, `/discover`)**: Empty-default search (`Search colleges...`) with live prefix/substring matching plus autonomous grounded web research via Gemini Search Grounding (`@google/genai`).
- **360° Verified Institutional Profiles (`/colleges/[id]`)**: Institutional overview, departments/branches, NAAC/NBA/NIRF separation, infrastructure & interactive Google Maps (`@vis.gl/react-google-maps`), student/faculty demographics, clubs & hackathons, branch-wise placements, explainable opportunity scoring, and integrated proposal studio (`#proposal`).
- **Placement Intelligence (`/placements`)**: Multi-filter SQLite-backed analytics, Recharts visualizations (including branch-specific historical trends for every offered branch), AI insights separating retrieved facts from limitations, and CSV/PDF export. Strictly enforces **Missing Data ≠ Zero** (`NULL` -> `Not Available`).
- **Explainable Opportunity Scoring (`/scores`)**: Configurable 30% Intake / 40% Placement Gap / 30% Package Gap formula with proportional renormalization when metrics are `NULL`, paired with training recommendations matched strictly to the user's registered company catalog.
- **Professional B2B Proposal Studio (`/colleges/[id]#proposal`, `/outreach`)**: 8 templates, 18 structured sections, editable cover & commercial placeholders, rich editing, version history, duplication, AI section improvement/regeneration, shareable links, Print, PDF (`jspdf`), and DOCX (`docx`) export.
- **Multi-Channel Outreach & CRM Pipeline (`/outreach`, `/pipeline`)**: Client-side Firebase Gmail OAuth (drafting, sending with PDF attachments, fetching replies) gated behind explicit human approval, manual WhatsApp/phone scripts & loggers, Response/Objection Assistant, `"What Should We Do Next?"` advisor, Do-Not-Contact opt-out, Kanban/Table CRM, and persistent follow-up tasks.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Seeded demo workspace accounts are automatically available on first launch (`charantejareddychelle258@gmail.com` / `CampusIntel@2026`).

See `/docs/ARCHITECTURE.md` for system diagrams, ERD, API routes, and demo script.
