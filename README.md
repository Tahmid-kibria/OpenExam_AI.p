# OpenExam AI
 
A full-stack Student and Teacher academic workspace built for secondary, higher-secondary, and university learners and educators — featuring 20-language localization, adaptive study planning, exam preparation, OMR and written script grading, Google Classroom integration, and cloud sync.

Built by **Tahmid Kibria** (Team Leader, RSIC) — [tahmid.html-5.me](https://tahmid.html-5.me/) · [rsic.my-board.org](https://rsic.my-board.org/)

---

## Core Modules

### Student Workspace
- **Study Planner & Syllabus Strategist**: Upload or enter syllabus details and exam routines to generate daily targets, priority blocks, homework tracking, smart notes, alarms, and chapter YouTube lecture recommendations.
- **Study Assistant & Concept Lab**: Multilingual concept explanations, image-based question solving, interactive science simulations, and guided oral viva practice.
- **Exam Center & Mistake Mirror**: Curriculum-aligned MCQ and creative (সৃজনশীল) practice sessions, automated mistake tracking (`open` to `fixed`), GPA target calculator, flashcards, and pre-exam checklists.
- **Focus Shield & Wellbeing Sanctuary**: Deep-focus timers, custom distraction domain blocklist, mood tracking, breathing reset exercises, and a PIN-locked private reflection journal.
- **Google Classroom Sync & Peer Leaderboards**: Sync coursework directly from Google Classroom and compare verified study minutes and streaks with classmates.
- **OpenExam AI v2.4 Workspace Agent**: Fast streaming assistant with tool access across the calendar, alarms, notes, syllabus planner, YouTube lectures, interactive 3D Earth & street maps, theme/language settings, and workspace navigation.

### Teacher Workspace
- **AI OMR & Full Khata Grader**: Scan printed OMR sheets or handwritten scripts with instant scoring, rubric breakdowns, and board-grade calculation.
- **Marksheet & Batch Analytics**: Automated NCTB grade computation (A+ to F), merit sorting, and exportable marksheets.
- **Question Paper & Rubric Builder**: Generate structured MCQ and creative (ক, খ, গ, ঘ) exam papers ready for classroom printing.
- **School Operations & Teacher Suite**: Attendance sheets, exam seating plans, tuition fee records, lesson planning, viva grading, question banks, and parent-teacher summary reports.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Three.js, Lucide Icons
- **Backend**: Node.js, Express 5, `tsx`, `@google/genai`
- **Database & Mail**: Turso (`@libsql/client`) with local browser fallback, Nodemailer SMTP
- **Integrations**: Google Classroom OAuth (`firebase` / Google Identity), Three.js interactive 3D Earth & OpenStreetMap location lookup

---

## Quick Start

### Windows (`start.bat`)
Double-click `start.bat` for an interactive control menu (Start, Stop, Restart, Build & Run Production, Install Dependencies, Unblock Files), or run directly from Command Prompt / PowerShell:

```bat
start.bat on        :: Start development server on http://localhost:3000
start.bat off       :: Stop running server on port 3000
start.bat restart   :: Restart the server cleanly
start.bat build     :: Build frontend bundle and start production server
start.bat unblock   :: Remove Windows Zone.Identifier Mark-of-the-Web flags
```

> **Windows Security Warning Note**: If Windows shows *"The publisher could not be verified"* when opening a downloaded copy of `start.bat` for the first time, right-click `start.bat` -> **Properties** -> check **Unblock** -> **OK** (or uncheck *"Always ask before opening this file"* and click **Run** once). After running, `start.bat` automatically clears the download lock across the folder.

### Linux / macOS / Manual CLI

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your keys as needed:
   ```env
   AUTH_SECRET=your_random_secret
   GEMINI_API_KEYS=your_gemini_api_key
   TURSO_DATABASE_URL=
   TURSO_AUTH_TOKEN=
   SMTP_HOST=
   SMTP_PORT=
   SMTP_USERNAME=
   SMTP_PASSWORD=
   SMTP_FROM=
   YOUTUBE_API_KEY=
   VITE_GOOGLE_MAPS_API_KEY=
   ```
   > Interactive 3D Earth and street map search work out of the box without requiring a Maps API key.

3. **Run development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000)

4. **Type-check and production build**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Project Structure

```text
openexam-ai/
├── data/                   # Curriculum catalog & leaderboard seed data
├── public/                 # Static brand assets and favicon
├── src/
│   ├── components/         # Student, Teacher, 3D Earth, Agent, and Auth UI
│   ├── data/               # 20-language dictionaries, world geo data, catalogs
│   ├── services/           # Google Classroom OAuth & REST wrappers
│   ├── types/              # TypeScript interfaces and loader config
│   └── utils/              # Cursive SVG paths and Web Audio sound engine
├── index.html              # Application entry document
├── server.ts               # Express API server & Vite middleware
├── start.bat               # Windows server launcher (start / stop / restart)
├── package.json            # Dependencies and npm scripts
└── vite.config.ts          # Vite bundler configuration
```

---

## License

Proprietary software — see [license.md](license.md) for terms.
