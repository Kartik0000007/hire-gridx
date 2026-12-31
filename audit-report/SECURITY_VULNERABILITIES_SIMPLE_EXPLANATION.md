# HireGrid Security Vulnerabilities — Simple, Beginner-Friendly Guide (`SECURITY_VULNERABILITIES_SIMPLE_EXPLANATION.md`)

This guide explains every confirmed and suspected security flaw found in **HireGrid_WebVersion** in plain English, without heavy cybersecurity jargon.

---

## Confirmed Vulnerabilities

### 1. Stored XSS in Question Diagrams & Math (`HG-003`) — **CRITICAL**

1. **What is it?**  
   **Cross-Site Scripting (XSS)** happens when a website takes untrusted text or image code (like `<svg>`) and drops it directly into the web page as live HTML without cleaning out hidden JavaScript commands first.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid/src/components/common/SvgDiagram.jsx` (line `136`)  
   - `HireGrid_WebVersion/hire_grid/src/components/common/MathText.jsx` (lines `14` and `38`)
3. **Why is it dangerous?**  
   Imagine someone creates or edits an exam question and hides `<svg onload="...">` inside the diagram code. When any student opens that quiz—or an admin previews it—the student's browser automatically runs that hidden JavaScript as if HireGrid wrote it.
4. **What damage can it cause?**  
   Because HireGrid stores login tokens in browser `localStorage`, that hidden script can silently copy a student's or administrator's login token and send it to an attacker, taking over their entire account.
5. **How can it be fixed?**  
   Clean every diagram with `DOMPurify` (already installed in `hire_grid/package.json`) and turn Mermaid's strict mode back on:
   ```jsx
   import DOMPurify from "dompurify";
   // In SvgDiagram.jsx:
   const cleanSvg = DOMPurify.sanitize(decodedSvg, {
     USE_PROFILES: { svg: true, svgFilters: true },
     FORBID_TAGS: ["script", "foreignObject"],
   });
   // In MathText.jsx:
   mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
   ```
6. **How can I verify the fix?**  
   Put `<svg onload="window.__hacked=true">` into a test question's `svgCode` field locally, open Preview, and check in browser DevTools Console that `window.__hacked` is `undefined`.

---

### 2. Unsafe File Upload Validation on `/local-upload` (`HG-004`) — **CRITICAL**

1. **What is it?**  
   The backend upload endpoint lets users upload files without checking what kind of file it really is—if the uploader simply leaves out the `fileSize` query parameter. Also, WebP image checking has a logic bug, and file deletion doesn't lock paths to the `uploads/` folder.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/modules/storage/storage.routes.js` (lines `52–57`, `74`)  
   - `HireGrid_WebVersion/hire_grid_backend/src/services/storage.service.js` (lines `104–116`, `213`)
3. **Why is it dangerous?**  
   An attacker can send `?fileName=evil.html` without `&fileSize=123` to upload an interactive HTML or SVG web page onto your backend domain. Anyone who opens `/uploads/evil.html` runs attacker JavaScript on HireGrid's origin.
4. **What damage can it cause?**  
   Login session hijacking, phishing pages hosted on your official domain, corrupted WebP uploads, and potential deletion of server files outside `uploads/`.
5. **How can it be fixed?**  
   Always validate the actual uploaded `Buffer` size (`req.body.length`), file extension, and magic-byte header—never skip validation when `fileSize` is missing:
   ```js
   const actualSize = req.body.length;
   validateFile(fileName, contentType, actualSize, req.body);
   ```
   Also fix `deleteFile()` to verify `path.resolve(uploadDir, key)` starts with `path.resolve(uploadDir) + path.sep`.
6. **How can I verify the fix?**  
   Try uploading a `.html` file to `/api/storage/local-upload?fileName=test.html` without `fileSize` and verify the server rejects it with HTTP `400`.

---

### 3. Broken Login Session Rules, Device-Limit Bypass & Crashing Logout (`HG-005`) — **CRITICAL**

1. **What is it?**  
   Four related security mistakes in authentication:
   - Anyone can pretend to be the mobile app (`platform=app`) to bypass HireGrid's single-device restriction.
   - `jwt.verify` uses the wrong option spelling (`algorithm` instead of `algorithms`).
   - Token revocation checks (`token_version`) happen *before* `req.user` is even defined, so stolen tokens still work after password resets.
   - Clicking Logout calls a database function (`incrementTokenVersion`) that doesn't exist yet, crashing the server endpoint.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/modules/auth/auth.service.js` (lines `18`, `284`, `320`)  
   - `HireGrid_WebVersion/hire_grid_backend/src/middlewares/auth.middleware.js` (lines `28–34`)
3. **Why is it dangerous?**  
   If a student shares or leaks their login, or logs out on a public computer, the old 7-day token keeps working! And anyone opening `/api/auth/google?platform=app` skips device checks completely.
4. **What damage can it cause?**  
   Account sharing (lost revenue), inability to kick out an attacker after a password change, and broken Logout button errors.
5. **How can it be fixed?**  
   Only trust mobile bypass when the secret `x-app-key` matches (`req.isTrustedApp === true`), spell `algorithms: [JWT_ALGORITHM]` properly, put `token_version` into every token, implement `incrementTokenVersion(userId)` in `auth.repository.js`, and check the DB version *after* decoding the token.
6. **How can I verify the fix?**  
   Log in, save the JWT, call `/api/auth/logout` (verify HTTP `200`, not `500`), then reuse the saved JWT on `/api/users/me` and verify it returns `401`.

---

### 4. Free Access to Paid Revision Tests & Unlimited XP Farming (`HG-006`) — **CRITICAL**

1. **What is it?**  
   The backend endpoint that starts a Daily Revision test never checks if the student actually paid for or has permission for that topic. Furthermore, the submit endpoint never marks a revision session as "finished."
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/modules/revision/revision.controller.js` (lines `384–415`, `550–650`)
3. **Why is it dangerous?**  
   A free student can call `/api/revision/start` with a paid topic ID, get all the questions, submit random answers to receive the `correctAnswers` list, and then submit 100% right answers 50 times in a row using the same `sessionId`.
4. **What damage can it cause?**  
   Students bypass paid plans completely, and someone can jump to #1 on the leaderboard in seconds with fake XP.
5. **How can it be fixed?**  
   Check `verifyUserItemAccess()` before starting any revision test, and lock the session row (`WHERE id=$1 AND status='active'`) inside a database transaction on submit so each session can only be graded once.
6. **How can I verify the fix?**  
   Test starting a paid revision topic as a free student (expect `403`), and submit a valid session twice (expect `409` on the second submit).

---

### 5. Self-Approved Device Requests & Unlimited Exam Time / XP Trick (`HG-007`) — **CRITICAL**

1. **What is it?**  
   - The device unlock request endpoint lets the user's browser send `"status": "approved"` and even another person's `userId`.
   - Timed exam submission does not reject answers sent after the deadline (`expires_at`), and gives full XP every time a student beats their previous score slightly.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/modules/users/users.controller.js` (`createDeviceRequest`)  
   - `HireGrid_WebVersion/hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js` (lines `288–297`, `409`)
3. **Why is it dangerous?**  
   Instead of waiting for an admin to review a device unlock request, a student can approve their own request instantly via a simple script—or submit a 30-minute test after 3 hours.
4. **What damage can it cause?**  
   Bypasses admin security reviews, ruins timed assessment fairness, and distorts student rankings.
5. **How can it be fixed?**  
   Always set `userId = req.user.id` and `status = 'pending'` on the server; reject late exam submissions past `expires_at`; only award the *difference* `(newXP - oldXP)`.
6. **How can I verify the fix?**  
   Send `{"status": "approved"}` to `POST /api/device-requests` and confirm the database row is saved as `"pending"`.

---

### 6. Students Can Read, Edit & Delete Admin Revision Questions (`HG-008`) — **CRITICAL**

1. **What is it?**  
   The admin endpoints for `/api/admin/revision-questions` only check "Is this person logged in?" (`authenticate`), and forgot to check "Is this person an Admin or Content Manager?" (`authorize`).
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/routes/api.routes.js` (lines `163–165`)
3. **Why is it dangerous?**  
   Any normal student account can send a `DELETE` or `GET` request to `/api/admin/revision-questions` and wipe out the revision bank or read all hidden questions and answers.
4. **What damage can it cause?**  
   Total loss of revision questions or exposure of upcoming questions/answers.
5. **How can it be fixed?**  
   Add `authorize("admin", "content_manager")` right after `authenticate` (or as middleware on lines `163–165`):
   ```js
   router.delete("/admin/revision-questions/:id", authorize("admin", "content_manager"), revisionController.deleteQuestion);
   ```
6. **How can I verify the fix?**  
   Call `GET /api/admin/revision-questions` using a student token and confirm HTTP `403 Forbidden`.

---

### 7. Content Managers Can Bypass Web/App Restrictions (`HG-009`) — **CRITICAL**

1. **What is it?**  
   The helper function that checks whether a Content Manager is restricted to `"web"` only or `"app"` only fails **open** (returns `true`) if `user` is empty, and skips checks if the request omits the `platform` field.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/utils/platformHelper.js` (lines `244`, `271–276`)
3. **Why is it dangerous?**  
   A `"web"`-only manager can leave `"platform"` blank when creating an exam or branch, which defaults to `"both"`, sneaking unapproved content onto the mobile app.
4. **What damage can it cause?**  
   Unauthorized content changes across platforms and broken role separation.
5. **How can it be fixed?**  
   Throw `403` whenever `!user`, and treat a missing `targetPlatform` as `"both"` on creation so restricted managers must specify their allowed platform.
6. **How can I verify the fix?**  
   Run unit test assertions passing `null` for `user` and `undefined` for `targetPlatform` to `validateContentManagerPlatformAccess` and assert both throw `403`.

---

### 8. Login Tokens Saved in `localStorage` (`HG-010`) — **CRITICAL**

1. **What is it?**  
   HireGrid saves user and administrator login tokens (`token`) inside browser `localStorage`, which is accessible to every JavaScript snippet running on the page.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid/src/lib/authGuard.js`, `src/lib/api.js`, `StudentAuth.jsx`, `AdminAuth.jsx`
3. **Why is it dangerous?**  
   Combined with XSS bugs (`HG-003`, `HG-004`), any JavaScript injection instantly steals admin and student tokens.
4. **What damage can it cause?**  
   Silent takeover of admin and student sessions lasting up to 7 days.
5. **How can it be fixed?**  
   Have the backend set login tokens in `HttpOnly`, `Secure`, `SameSite=Strict` cookies instead of returning them for `localStorage`, so JavaScript cannot read the token at all.
6. **How can I verify the fix?**  
   Log in and inspect DevTools -> Application -> Local Storage to verify no JWT token is stored there.

---

### 9. Real-Time SSE Broadcast Header Overrides CORS (`HG-012`) — **HIGH**

1. **What is it?**  
   The live-updates stream manually sets `"Access-Control-Allow-Origin": "*"` (allowing any random website to try reading responses) while simultaneously blocking legitimate browser `EventSource` logins and burning the user's 7-day JWT into a single-use blacklist.
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid_backend/src/services/realtime.service.js` (lines `54–60`, `99`) and `src/routes/api.routes.js` (lines `31`, `175`)
3. **How can it be fixed?**  
   Restrict SSE CORS to your approved `CORS_ORIGIN` list and mint short-lived (30-second) one-time stream tickets instead of putting the main JWT in the URL or `usedTickets`.

---

### 10. Third-Party Package Risks & Server Payment Key SDK in Frontend (`HG-023`) — **HIGH**

1. **What is it?**  
   The server-side `razorpay` package (`2.9.9`) is listed in browser frontend dependencies, and backend/frontend dependencies lock versions with published advisories (`multer 2.2.0` file-descriptor DoS; `mermaid 11.16.0` prototype pollution / infinite loop; `nodemailer 9.0.3` parser advisories).
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid/package.json` (`razorpay`) and lockfiles in both `hire_grid/` and `hire_grid_backend/`
3. **How can it be fixed?**  
   Uninstall `razorpay` from `hire_grid/package.json`, update `multer >= 2.3.0`, `mermaid >= 11.16.1`, `react-router-dom >= 7.18.5+`, and latest `nodemailer`, and fail CI if `npm audit` finds high/critical CVEs.

---

### 11. Broken Security Headers in Root `vercel.json` & Ephemeral Local Storage (`HG-025`) — **HIGH**

1. **What is it?**  
   The root `vercel.json` uses invalid JavaScript syntax (`//` comments, `process.env.NODE_ENV`), allows `'unsafe-inline'` scripts in Content-Security-Policy, and misspells `frame-ancestors` as `frameAncestors` (so browsers ignore clickjacking CSP protection). Meanwhile `.env.example` defaults `STORAGE_PROVIDER=local`, which loses uploaded files when Render restarts.
2. **Where is it?**  
   - `vercel.json` (lines `1–79`) and `HireGrid_WebVersion/hire_grid_backend/.env.example` (line `38`)
3. **How can it be fixed?**  
   Delete or replace the broken root `vercel.json`, configure valid CSP (`frame-ancestors 'none'`, no `'unsafe-inline'` scripts) inside `HireGrid_WebVersion/hire_grid/vercel.json`, and switch production `STORAGE_PROVIDER` to `s3` (Cloudflare R2).

---

## Potential / Suspected Security Risks

### 12. Leftover Firebase / Firestore Client Code (`HG-024`) — **STRONGLY SUSPECTED**

1. **What is it?**  
   Even though HireGrid moved to PostgreSQL, frontend files still include Firebase project credentials (`firebase-applet-config.json`) and Firestore reads/writes in `StudentDashboard.jsx` and `AdminModulesTab.jsx` (lines `880–935`).
2. **Where is it?**  
   - `HireGrid_WebVersion/hire_grid/firebase-applet-config.json` & `src/firebase.js` & `AdminModulesTab.jsx`
3. **Why is it marked "Suspected" rather than "Confirmed"?**  
   A Firebase web `apiKey` is meant to be public, so security depends on your **Firestore Security Rules** stored on Google's servers (which we cannot inspect from local files). If those cloud rules are loose, anyone could use the exposed config to read or alter user/module documents directly.
4. **How can it be fixed?**  
   Check Firebase Console -> Firestore -> Rules, lock all collections (`allow read, write: if false;`), and delete `firebase.js` / Firestore calls once PostgreSQL migration is 100% complete.
