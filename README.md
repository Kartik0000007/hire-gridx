# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
# 🚀 HireGridX Student Mobile App

A high-performance Flutter mobile application for **HireGridX** — the placement-preparation platform.

---

## 📱 Features Built & Architecture

- **Clean Architecture & Decoupled Seams**: Repository interfaces decouple UI and State from network implementations.
- **Dark Matte Design System**: Strict adherence to the `AppColors` and `AppTextStyles` tokens (Green, Yellow, Matte Black, Deep Blue).
- **Persistent Bottom Navigation**: GoRouter `StatefulShellRoute` preserving state across Home, Learn, Missions, Plans, and Profile.
- **Full-Screen Exam Engine**: Countdown timer, interactive question palette bottom-sheet, single-select MCQs, review bookmarking, confirm dialogs, and confetti result celebration.
- **All 29 Screen Flows**:
  1. Splash Screen
  2. Login Screen
  3. Sign Up Screen
  4. OTP Verification Screen
  5. Forgot Password Screen
  6. Branch Selection Screen
  7. Student Dashboard
  8. Companies List
  9. Company Detail & Assessments
  10. My Learning (Modules / Subjects / My Progress)
  11. Module Detail
  12. Exam Screen
  13. Exam Result Screen
  14. Missions & Leaderboard
  15. Mission Detail
  16. Plans & Pricing
  17. Payment Method (UPI QR / Card / NetBanking)
  18. Payment Status Confirmation
  19. Profile Screen
  20. Edit Profile Screen
  21. Subscriptions & Payment History
  22. Settings Screen
  23. Device Management
  24. Change Branch
  25. Help & Support
  26. Send Feedback
  27. Notifications Screen
  28. Motivation & Milestone Screen
  29. No Internet / Error States

---

# 🚀 HireGridX Student Mobile App

A high-performance Flutter mobile application for **HireGridX** — the placement-preparation platform, wired directly to the real Node.js + Express backend.

---

## 🔌 Backend Integration & Endpoints

The Flutter app is connected directly to the production Node + Express backend via `Dio` with automatic JWT header injection, 3-step retry backoff (300ms → 700ms → 1500ms) for Neon database cold-starts, 18s server timeout guard, stable hardware-backed device ID generation, single-device lock enforcement, and 401 session clearing.

### Configured Endpoint Contracts (Inspected from Express routes)

| Category | Method | Endpoint | Request / Response Details |
|---|---|---|---|
| **Auth** | `POST` | `/api/auth/signup` | Body: `{ name, email, password, branch, semester, role: "student" }` |
| **Auth** | `POST` | `/api/auth/login` | Body: `{ email, password, isAdminLogin: false, deviceId, deviceName }`. Handles device-switch limit status (HTTP 403 `deviceLimitReached`). |
| **Auth** | `GET` | `/api/auth/me` | Fetches active student profile & subscription state. Cached locally for instant cold start. |
| **Auth (OTP)** | `POST` | `/api/auth/send-otp` | Body: `{ email }`. Used for password reset and OTP verification. |
| **Auth (OTP)** | `POST` | `/api/auth/verify-otp` | Body: `{ email, otp }`. Confirmed against `authRoutes.js`. |
| **Auth (OTP)** | `POST` | `/api/auth/resend-otp` | Body: `{ email }`. Confirmed against `authRoutes.js`. |
| **Companies** | `GET` | `/api/companies` | List of company tiers, hiring tests, and logos. Offline cached. |
| **Modules** | `GET` | `/api/branches/active` | Active branch listing. Offline cached. |
| **Modules** | `GET` | `/api/modules` | Module listings by discipline/subject (`where_parentId`). |
| **Exam Engine** | `POST` | `/api/attempts/start` | Body: `{ moduleId }` → returns shuffled questions, remaining timer, and previous answers if resuming an attempt. |
| **Exam Engine** | `POST` | `/api/attempts/:id/sync` | Periodic 30s + on-change answer sync. Anti-cheat `violationCount` sent on app backgrounding. |
| **Exam Engine** | `POST` | `/api/attempts/:id/submit` | Body: `{ answers, timeTaken, violationCount }` → computes score, accuracy, XP, and result breakdown. |
| **Placement Missions** | `GET` | `/api/placement-mission/missions` | Active placement mission details & test syllabus. |
| **Placement Missions** | `GET` | `/api/placement-mission/leaderboard` | Global ranking board in `Asia/Kolkata` daily cycles. |
| **Plans & Payments** | `GET` | `/api/plans` | Pricing tiers and feature access lists. Offline cached. |
| **Plans & Payments** | `POST` | `/api/payment-requests` | Body: `{ itemId, itemType, itemName, transactionId, amount, duration }`. |
| **Storage / Media** | `POST` | `/api/storage/local-upload` & S3 presigned URL | Upload profile photos, feedback screenshots, and payment proof. |

---

## 🛠️ Running the App with Backend

### 1. Default (Localhost API / Dev)
```bash
cd application
flutter run
```

### 2. Specifying a Custom LAN IP / Ngrok / Production URL
```bash
flutter run --dart-define=API_BASE_URL=http://192.168.1.100:5000/api
```
Or for production:
```bash
flutter run --dart-define=API_BASE_URL=https://api.hiregrid.in/api
```

### 3. Running Widget and Integration Tests
```bash
flutter test
```

# 🚀 Hire_Grid

Hire_Grid is a full-stack placement preparation platform designed to help students prepare for company recruitment processes. The platform provides company-specific aptitude questions, exam preparation, and role-based dashboards for administrators, content managers, and students.

---

## 📌 Features

### 👨‍🎓 Student Dashboard
- User Registration & Login
- Secure Authentication
- View Available Companies
- Free & Premium Company Content
- Purchase Premium Companies
- Company-wise Practice Questions
- Instant Answer Validation (Correct/Wrong)
- Track Practice Progress
- Responsive Dashboard

---

### 🛠️ Super Admin Dashboard
- Manage Users
- Manage Content Managers
- Manage Companies
- Manage Exams
- Manage Questions
- Manage Categories
- View Analytics
- Manage Premium Content
- Full Platform Control

---

### ✍️ Content Manager Dashboard
- Add Companies
- Update Company Information
- Create Exams
- Add Questions
- Edit Questions
- Manage Study Content
- Manage Practice Tests

---

## 🚀 Performance & Cold-Start Strategy

HireGrid implements production-grade mitigations for Render and Neon free-tier cold starts:
- **Lightweight `/health` and `/ping` endpoints**: Enables zero-SQL keep-alive pings to prevent Render instance sleep.
- **Neon Connection Pooling & Exponential Retry Backoff**: Automatic fallback to pooled connection strings (`-pooler`) with 300ms/700ms/1500ms query retries on compute wake.
- **In-Memory Cache & Server Timeout**: 18s request timeout guard and response caching on high-frequency read endpoints.
- **Cold-Start Aware Frontend UX**: Skeleton screens on initial load and friendly notification toasts if server response exceeds 3 seconds.
- **Scheduled Keep-Alive Workflow**: See [`KEEP_ALIVE.md`](KEEP_ALIVE.md) for GitHub Actions cron setup.

---

## 🏗️ Tech Stack

### Frontend
- React.js
- React Router
- Tailwind CSS
- CSS

### Backend
- Node.js
- Express.js

### Database
- PostgreSQL (Neon Serverless)

### Authentication
- JWT Authentication
- Password Hashing

---

## 📂 Project Structure

```
hire-gridx/
│
├── frontend/                  # React + Vite web application
│   ├── src/
│   ├── public/
│   ├── vercel.json
│   ├── vite.config.js
│   └── package.json
│
├── backend/                   # Node.js + Express API server
│   ├── src/
│   ├── controllers/
│   ├── routes/
│   ├── middlewares/
│   ├── services/
│   ├── utils/
│   ├── config/
│   ├── scripts/
│   ├── tests/
│   ├── public/
│   ├── package.json
│   └── index.js
│
├── database/                  # PostgreSQL migrations, schemas, config & SQL scripts
│   ├── migrations/
│   ├── schemas/
│   ├── config/
│   ├── sql/
│   └── scripts/
│
├── application/               # Flutter mobile application (HireGridX)
│   ├── lib/
│   ├── test/
│   ├── assets/
│   ├── android/
│   ├── ios/
│   └── pubspec.yaml
│
├── .github/                   # CI/CD & keep-alive workflows
├── .agents/                   # Agent skills & tooling
├── docs/                      # Project & audit documentation
├── audit-report/              # Audit & remediation reports
├── README.md
└── .gitignore
```

---

## 👥 User Roles

### Super Admin
- Full system access
- Manage all users
- Manage companies
- Manage exams
- Manage premium content
- View reports and analytics

### Content Manager
- Add company details
- Upload exam questions
- Edit and update content
- Manage practice material

### Student
- Register/Login
- Browse companies
- Solve company questions
- Get instant correct/wrong feedback
- Purchase premium company content
- Practice anytime

---

## 💡 How It Works

1. Student creates an account.
2. Student logs in.
3. Dashboard displays available companies.
4. Companies are marked as:
   - 🟢 Free
   - 💎 Premium
5. Clicking a company opens its practice questions.
6. Student answers each question.
7. The system instantly checks whether the answer is correct or incorrect.
8. Premium companies require purchase before access.

---

## 🔐 Authentication

- Secure Login
- JWT Token Authentication
- Protected Routes
- Role-Based Access Control

---

## 📦 Installation

### Clone Repository

```bash
git clone https://github.com/yourusername/Hire_Grid.git
```

---

### Backend

```bash
cd backend

npm install

npm start
```

---

### Frontend

```bash
cd frontend

npm install

npm run dev
```

---

### Application (Flutter)

```bash
cd application

flutter pub get

flutter run
```

---

### Database

See [`database/README.md`](database/README.md) for migrations, schemas, pool config, and SQL verification scripts.

---

## ⚙️ Environment Variables

Create a `.env` file inside the backend folder.

```env
PORT=5000

DATABASE_URL=your_database_connection_string

JWT_SECRET=your_jwt_secret

EMAIL_USER=your_email

EMAIL_PASSWORD=your_email_password
```

---

## 📈 Future Enhancements

- Mock Interviews
- Coding Assessments
- Resume Builder
- AI Career Guidance
- Company Interview Experience Sharing
- Student Performance Analytics
- Leaderboard
- Certificates
- Email Notifications
- Payment Gateway Integration

---

## 🎯 Project Goal

Hire_Grid aims to bridge the gap between students and campus placements by providing company-specific preparation resources, practice exams, and premium learning content through a simple and scalable platform.

---

## 👨‍💻 Developed By

**kartik kanzariya**

btech Student

India

---

## 📜 License
2026

This project is licensed under the MIT License.

---

⭐ If you found this project helpful, consider giving it a Star on GitHub!
