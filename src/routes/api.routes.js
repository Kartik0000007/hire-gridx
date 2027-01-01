const express = require("express");
const router = express.Router();

// Middlewares
const authenticate = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/role.middleware");
const { apiRateLimiter, sensitiveActionRateLimiter } = require("../middlewares/rateLimit.middleware");
const { cacheResponse, invalidateCacheMiddleware } = require("../middlewares/cache.middleware");

// Controllers
const { parserController } = require("../modules/parser");
const { examAttemptsController } = require("../modules/exam-attempts");
const { modulesController } = require("../modules/modules");
const { companiesController } = require("../modules/companies");
const { plansController } = require("../modules/plans");
const { branchesController } = require("../modules/branches");
const { gateController } = require("../modules/gate");
const { usersController } = require("../modules/users");
const { adminUsersController } = require("../modules/admin-users");
const { miscController } = require("../modules/misc");
const { revisionController } = require("../modules/revision");

// Payments (Razorpay) - mounted BEFORE global auth so webhook stays public
const paymentsRouter = require("./payments.routes");
router.use("/payments", paymentsRouter);

// FUNC-004 / UX-003: Active branches are public so signup can load them dynamically
router.get("/branches/active", (req, res, next) => branchesController.getActiveBranches(req, res, next));

// Protect all other /api routes mounted on this router
router.use(authenticate);
router.use(apiRateLimiter);

// Cache-Control headers for GET endpoints
router.use((req, res, next) => {
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "private, max-age=10");
  }
  next();
});

// Parse MCQ (Gemini) — SEC-019: rate limited to prevent abuse
router.post("/parse-mcq", sensitiveActionRateLimiter, authorize("admin", "content_manager"), (req, res, next) => parserController.parseMcq(req, res, next));

// Exam Attempts
router.post("/attempts/start", sensitiveActionRateLimiter, (req, res, next) => examAttemptsController.startExamAttempt(req, res, next));
router.post("/attempts/:id/sync", (req, res, next) => examAttemptsController.syncExamAttempt(req, res, next));
router.post("/attempts/:id/submit", sensitiveActionRateLimiter, (req, res, next) => examAttemptsController.submitExamAttempt(req, res, next));
router.get("/attempts/:id/review", (req, res, next) => examAttemptsController.getExamAttemptReview(req, res, next));
router.get("/attempts/:id", (req, res, next) => examAttemptsController.getExamAttemptReview(req, res, next));

// Security Logs
router.post("/security-logs", (req, res, next) => miscController.logSecurityEvent(req, res, next));
router.get("/security-logs", authorize("admin"), (req, res, next) => miscController.getSecurityLogs(req, res, next));

// Modules (SEC-004: No route-level cache on user/branch-filtered endpoints — authorization must run before response)
router.get("/modules", (req, res, next) => modulesController.getModules(req, res, next));
router.post("/modules", invalidateCacheMiddleware("/modules"), (req, res, next) => modulesController.saveModules(req, res, next));
router.delete("/modules/:id", invalidateCacheMiddleware("/modules"), (req, res, next) => modulesController.deleteModule(req, res, next));
router.get("/modules/:id/questions", (req, res, next) => modulesController.getModuleQuestions(req, res, next));

// Stats
router.get("/stats", (req, res, next) => miscController.getStats(req, res, next));

// Scores — SEC-008: /scores submit gated (bypasses timed attempt & anti-cheat); students use /attempts/* instead
router.get("/scores", (req, res, next) => examAttemptsController.getScores(req, res, next));
router.post("/scores", authorize("admin", "content_manager"), (req, res, next) => examAttemptsController.submitScore(req, res, next));

// Companies (SEC-004: No route-level cache on user/branch-filtered endpoints)
router.get("/companies", (req, res, next) => companiesController.getCompanies(req, res, next));
router.post("/companies", invalidateCacheMiddleware("/companies"), (req, res, next) => companiesController.saveCompany(req, res, next));
router.delete("/companies/:id", invalidateCacheMiddleware("/companies"), (req, res, next) => companiesController.deleteCompany(req, res, next));

// Exams (SEC-004: No route-level cache on user/branch-filtered endpoints)
router.get("/exams", (req, res, next) => companiesController.getExams(req, res, next));
router.post("/exams", invalidateCacheMiddleware("/exams"), (req, res, next) => companiesController.saveExam(req, res, next));
router.delete("/exams/:id", invalidateCacheMiddleware("/exams"), (req, res, next) => companiesController.deleteExam(req, res, next));

// Settings
router.get("/settings/:id", cacheResponse(30000), (req, res, next) => miscController.getSettings(req, res, next));
router.post("/settings/:id", authorize("admin"), invalidateCacheMiddleware("/settings"), (req, res, next) => miscController.saveSettings(req, res, next));

// Plans (SEC-004: No route-level cache on user/branch-filtered endpoints)
router.get("/plans", (req, res, next) => plansController.getPlans(req, res, next));
router.get("/plans/:id", (req, res, next) => plansController.getPlanById(req, res, next));
router.post("/plans", invalidateCacheMiddleware("/plans"), (req, res, next) => plansController.savePlan(req, res, next));
router.delete("/plans/:id", invalidateCacheMiddleware("/plans"), (req, res, next) => plansController.deletePlan(req, res, next));

// Payment Requests
router.get("/payment-requests/my", (req, res, next) => plansController.getMyPaymentRequests(req, res, next));
router.get("/payment-requests", authorize("admin"), (req, res, next) => plansController.getPaymentRequests(req, res, next));
router.post("/payment-requests", (req, res, next) => plansController.createPaymentRequest(req, res, next));
router.put("/payment-requests/:id", authorize("admin"), (req, res, next) => plansController.updatePaymentRequest(req, res, next));
router.delete("/payment-requests/:id", (req, res, next) => plansController.deletePaymentRequest(req, res, next));

// Hierarchy Nodes (SEC-004: No route-level cache on user/branch-filtered endpoints)
router.get("/hierarchy-nodes", (req, res, next) => companiesController.getHierarchyNodes(req, res, next));
router.post("/hierarchy-nodes", invalidateCacheMiddleware("/hierarchy-nodes"), (req, res, next) => companiesController.saveHierarchyNode(req, res, next));
router.delete("/hierarchy-nodes/:id", invalidateCacheMiddleware("/hierarchy-nodes"), (req, res, next) => companiesController.deleteHierarchyNode(req, res, next));

// GATE — SEC-004/008: No route-level cache; admin/content_manager only
router.get("/gate/branches", authorize("admin", "content_manager"), (req, res, next) => gateController.getGateBranches(req, res, next));
router.post("/gate/branches", authorize("admin", "content_manager"), invalidateCacheMiddleware("/gate"), (req, res, next) => gateController.saveGateBranch(req, res, next));
router.get("/gate/papers", authorize("admin", "content_manager"), (req, res, next) => gateController.getGatePapers(req, res, next));
router.post("/gate/papers", authorize("admin", "content_manager"), invalidateCacheMiddleware("/gate"), (req, res, next) => gateController.saveGatePaper(req, res, next));

// Branches & Access Mappings (SEC-004: No route-level cache on user/branch-filtered endpoints)
router.get("/branches", (req, res, next) => branchesController.getBranches(req, res, next));
router.post("/branches", invalidateCacheMiddleware("/branches"), (req, res, next) => branchesController.saveBranch(req, res, next));
router.put("/branches/:id", invalidateCacheMiddleware("/branches"), (req, res, next) => branchesController.saveBranch(req, res, next));
router.delete("/branches/:id", invalidateCacheMiddleware("/branches"), (req, res, next) => branchesController.deleteBranch(req, res, next));

router.get("/companies/:companyId/branches", (req, res, next) => branchesController.getCompanyBranches(req, res, next));
router.put("/companies/:companyId/branches", authorize("admin", "content_manager"), (req, res, next) => branchesController.saveCompanyBranches(req, res, next));
router.put("/companies-batch/branches", authorize("admin", "content_manager"), (req, res, next) => branchesController.saveCompanyBranchesBatch(req, res, next));

router.get("/content-mappings/:contentType/:contentId", (req, res, next) => branchesController.getContentMappings(req, res, next));
router.put("/content-mappings/:contentType/:contentId", authorize("admin", "content_manager"), (req, res, next) => branchesController.saveContentMappings(req, res, next));
router.put("/content-mappings-batch/:contentType", authorize("admin", "content_manager"), (req, res, next) => branchesController.saveContentMappingsBatch(req, res, next));

// User Management (Admin)
router.post("/users", (req, res, next) => usersController.updateUser(req, res, next));
router.get("/admin/questions", authorize("admin", "content_manager"), (req, res, next) => modulesController.getQuestionsAdmin(req, res, next));
router.get("/users", authorize("admin", "content_manager"), (req, res, next) => usersController.getUsers(req, res, next));
router.get("/users/:id", (req, res, next) => usersController.getUserById(req, res, next));
router.put("/users/:id", (req, res, next) => usersController.updateUser(req, res, next));
router.delete("/users/:id", authorize("admin"), (req, res, next) => usersController.deleteUser(req, res, next));

// Admin User Management
router.get("/admin_users", authorize("admin"), (req, res, next) => adminUsersController.getAdminUsers(req, res, next));
router.post("/admin_users", authorize("admin"), (req, res, next) => adminUsersController.saveAdminUser(req, res, next));
router.put("/admin_users/:id", authorize("admin"), (req, res, next) => adminUsersController.updateAdminUser(req, res, next));
router.delete("/admin_users/:id", authorize("admin"), (req, res, next) => adminUsersController.deleteAdminUser(req, res, next));

// Access & Device Requests
router.get("/access-requests", authorize("admin"), (req, res, next) => miscController.getAccessRequests(req, res, next));
router.get("/access-requests/my", (req, res, next) => miscController.getMyAccessRequests(req, res, next));
router.post("/access-requests", (req, res, next) => miscController.createAccessRequest(req, res, next));
router.put("/access-requests/:id", authorize("admin"), (req, res, next) => miscController.updateAccessRequest(req, res, next));

router.get("/device-requests", authorize("admin"), (req, res, next) => usersController.getDeviceRequests(req, res, next));
router.post("/device-requests", (req, res, next) => usersController.createDeviceRequest(req, res, next));
router.put("/device-requests/:id", authorize("admin"), (req, res, next) => usersController.updateDeviceRequest(req, res, next));

// Feedbacks
router.get("/feedbacks", authorize("admin", "content_manager"), (req, res, next) => miscController.getFeedbacks(req, res, next));
router.post("/feedbacks", (req, res, next) => miscController.createFeedback(req, res, next));
router.delete("/feedbacks/:id", authorize("admin", "content_manager"), (req, res, next) => miscController.deleteFeedback(req, res, next));

// Notifications, Purchases, Audit Logs (polling compatibility) — SEC-008: /purchases admin-only
router.get("/notifications", (req, res, next) => miscController.getNotifications(req, res, next));
router.patch("/notifications/:id/read", (req, res, next) => miscController.markNotificationRead(req, res, next));
router.put("/notifications/read-all", (req, res, next) => miscController.markAllNotificationsRead(req, res, next));
router.get("/purchases", authorize("admin"), (req, res, next) => miscController.getPurchases(req, res, next));
router.get("/audit-logs", authorize("admin"), (req, res, next) => miscController.getAuditLogs(req, res, next));
router.get("/audit_logs", authorize("admin"), (req, res, next) => miscController.getAuditLogs(req, res, next));

// Spaced Repetition Revision Modules (Admin)
router.get("/admin/revision-modules", authorize("admin", "content_manager"), (req, res, next) => revisionController.getAdminRevisionModules(req, res, next).catch(next));
router.post("/admin/revision-modules", authorize("admin", "content_manager"), invalidateCacheMiddleware("/admin/revision-modules"), (req, res, next) => revisionController.saveAdminRevisionModule(req, res, next).catch(next));
router.delete("/admin/revision-modules/:id", authorize("admin", "content_manager"), invalidateCacheMiddleware("/admin/revision-modules"), (req, res, next) => revisionController.deleteAdminRevisionModule(req, res, next).catch(next));
router.get("/admin/revision-modules/pool-size", authorize("admin", "content_manager"), (req, res, next) => revisionController.getPoolSize(req, res, next).catch(next));
router.get("/admin/revision-questions", authorize("admin", "content_manager"), (req, res) => res.json({ success: true, questions: [] }));
router.post("/admin/revision-questions", authorize("admin", "content_manager"), (req, res) => res.json({ success: true }));
router.delete("/admin/revision-questions/:id", authorize("admin", "content_manager"), (req, res) => res.json({ success: true }));

// Spaced Repetition Revision Modules (Student / App)
router.get("/revisions/schedules", (req, res, next) => revisionController.getUserRevisionSchedules(req, res, next));
router.post("/revisions/complete-topic", (req, res, next) => revisionController.completeTopic(req, res, next));
router.get("/revisions/start/:topicId", (req, res, next) => revisionController.startRevisionTest(req, res, next));
router.post("/revisions/start/:topicId", (req, res, next) => revisionController.startRevisionTest(req, res, next));
router.post("/revisions/submit", sensitiveActionRateLimiter, (req, res, next) => revisionController.submitRevisionTest(req, res, next));

// Real-Time SSE Stream Endpoint
const { handleSseConnection, issueStreamTicket } = require("../services/realtime.service");
// SEC-016: Exchange a valid login JWT for a short-lived, single-use opaque stream ticket.
router.post("/realtime/ticket", authenticate, (req, res) => {
  const ticket = issueStreamTicket(req.user.id, req.user.role);
  res.json({ success: true, ticket, expiresInMs: 5 * 60 * 1000 });
});
router.get("/realtime/stream", (req, res) => handleSseConnection(req, res));

module.exports = router;
