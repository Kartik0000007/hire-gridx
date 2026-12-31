const crypto = require("crypto");
const { pool } = require("../../database/connection");
const usersRepo = require("./users.repository");
const { ApiError } = require("../../utils/ApiError");
const { broadcastEntityEvent } = require("../../services/realtime.service");

class UsersService {
  async getUsers(query) {
    return usersRepo.getUsers(query);
  }

  async getUserById(id) {
    const user = await usersRepo.getUserById(id);
    if (!user) {
      throw new ApiError(404, "User not found");
    }
    return user;
  }

  async updateUser(id, fields, currentUser) {
    if (!id) {
      throw new ApiError(400, "User ID is required.");
    }

    if (currentUser && currentUser.role !== "admin" && currentUser.role !== "content_manager") {
      if (id !== currentUser.id) {
        throw new ApiError(403, "Access denied. You can only update your own profile.");
      }
    }

    const user = await usersRepo.getRawUser(id);
    if (!user) {
      throw new ApiError(404, "User not found");
    }

    const data = {
      name: user.name,
      branch: user.branch,
      semester: user.semester,
      xp: user.xp,
      level: user.level,
      rank: user.rank,
      specialization: user.specialization,
      hasFullPremium: user.has_full_premium,
      deviceId: user.device_id,
      maxDevices: user.max_devices !== undefined ? user.max_devices : 1,
      allowedDevices: user.allowed_devices || [],
      activePlanId: user.active_plan_id,
      planExpiry: user.plan_expiry ? Number(user.plan_expiry) : null,
      purchasedCompanies: user.purchased_companies || [],
      grantedCompanyAccess: user.granted_company_access || {},
      grantedSubjectAccess: user.granted_subject_access || {},
      grantedTopicAccess: user.granted_topic_access || {},
      grantedExamAccess: user.granted_exam_access || {},
      grantedModuleAccess: user.granted_module_access || {},
      theme: user.theme || 'dark',
      branchId: user.branch_id,
      collegeName: user.college_name || null,
      universityName: user.university_name || null,
      graduationYear: user.graduation_year !== undefined ? user.graduation_year : null,
      streak: user.streak !== undefined && user.streak !== null ? Number(user.streak) : 0,
      lastExamAttemptDate: user.last_exam_attempt_date || null
    };

    // FUNC-012: safe education fields are student-editable; streak is server-computed only
    const allowedStudentKeys = [
      "name", "branch", "semester", "theme", "branchId", "branch_id",
      "collegeName", "college_name", "universityName", "university_name",
      "graduationYear", "graduation_year"
    ];
    // SEC-008: Premium/device entitlement fields are admin-only; content_manager cannot grant premium.
    const adminOnlyKeys = ["hasFullPremium", "activePlanId", "planExpiry", "maxDevices", "allowedDevices", "purchasedCompanies", "grantedCompanyAccess", "grantedSubjectAccess", "grantedTopicAccess", "grantedExamAccess", "grantedModuleAccess", "streak", "lastExamAttemptDate", "last_exam_attempt_date"];const STUDENT_FIELD_ALIASES = {
      college_name: "collegeName",
      collegeName: "collegeName",
      university_name: "universityName",
      universityName: "universityName",
      graduation_year: "graduationYear",
      graduationYear: "graduationYear",
      branchId: "branchId",
      branch_id: "branchId",
    };
    const isValidEducationValue = (key, value) => {
      if (value === null || value === "DELETE_FIELD" || value === "") return true;
      if (key === "graduationYear") {
        const year = Number(value);
        return Number.isInteger(year) && year >= 1950 && year <= 2100;
      }
      return typeof value === "string" && value.length <= 200;
    };
    for (const key of Object.keys(fields)) {
      if (key === "id" || key === "password") continue;

      // Block non-admin from writing premium/device entitlement fields
      if (adminOnlyKeys.includes(key) || adminOnlyKeys.includes(key.split(".")[0])) {
        if (!currentUser || currentUser.role !== "admin") {
          continue;
        }
      }

      if (currentUser && currentUser.role !== "admin" && currentUser.role !== "content_manager") {
        const rootKey = key.split(".")[0];
        if (!allowedStudentKeys.includes(rootKey)) {
          continue;
        }
      }
      
      if (key.includes(".")) {
        const [parentKey, childKey] = key.split(".");
        if (data[parentKey] === null || typeof data[parentKey] !== "object") {
          data[parentKey] = {};
        }
        if (fields[key] === "DELETE_FIELD" || fields[key] === null) {
          delete data[parentKey][childKey];
        } else {
          data[parentKey][childKey] = fields[key];
        }
      } else {
        const targetKey = STUDENT_FIELD_ALIASES[key] || key;
        if (fields[key] === "DELETE_FIELD") {
          data[targetKey] = null;
        } else if (targetKey === "graduationYear") {
          const num = fields[key] === null || fields[key] === "" ? null : Number(fields[key]);
          const isStudent = currentUser && currentUser.role !== "admin" && currentUser.role !== "content_manager";
          if (isStudent && !isValidEducationValue(targetKey, fields[key])) continue;
          if (num !== null && (!Number.isInteger(num) || num < 1950 || num > 2100)) continue;
          data[targetKey] = num;
        } else if (["collegeName", "universityName"].includes(targetKey)) {
          const isStudent = currentUser && currentUser.role !== "admin" && currentUser.role !== "content_manager";
          if (isStudent && !isValidEducationValue(targetKey, fields[key])) continue;
          data[targetKey] = typeof fields[key] === "string" && fields[key].length > 200
            ? fields[key].slice(0, 200)
            : fields[key];
        } else {
          data[targetKey] = fields[key];
        }
      }
    }

    const oldBranchId = user.branch_id;
    const newBranchId = data.branchId;
    if (oldBranchId !== newBranchId && currentUser) {
      await pool.query(
        `INSERT INTO security_logs (id, user_id, user_name, user_email, event_type, details)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          crypto.randomUUID(),
          currentUser.id,
          currentUser.name || user.name || "Student",
          currentUser.email || user.email,
          "STUDENT_BRANCH_CHANGED",
          `Changed active branch from '${oldBranchId || "none"}' to '${newBranchId || "none"}'`
        ]
      ).catch(e => console.error("Audit log error:", e));
    }

    await usersRepo.updateUserRecord(id, data);
    return { success: true };
  }

  async deleteUser(id) {
    await usersRepo.deleteUser(id);
    return { success: true };
  }

  async getDeviceRequests() {
    return usersRepo.getDeviceRequests();
  }

  async createDeviceRequest(data, currentUser) {
    // SEC-007: Enforce server-side identity — client-supplied userId/status are never trusted.
    // The device request is always bound to the authenticated user and created in 'pending' state.
    if (!currentUser || !currentUser.id) {
      throw new ApiError(401, "Authentication required to request a device.");
    }
    const userId = currentUser.id;
    await usersRepo.createDeviceRequest({
      id: data.id || crypto.randomUUID(),
      userId,
      userName: data.userName || null,
      userEmail: data.userEmail || null,
      deviceId: data.deviceId || null,
      deviceName: data.deviceName || null,
      status: "pending"
    });
    return { success: true };
  }

  async updateDeviceRequest(id, status) {
    const devReq = await usersRepo.updateDeviceRequestStatus(id, status);
    if (!devReq) {
      throw new ApiError(404, "Device request not found");
    }
    broadcastEntityEvent({
      entity: "device",
      action: status === "approved" ? "approved" : "rejected",
      id,
      platform: "app",
      targetUserId: devReq.user_id,
      data: { id, status, userId: devReq.user_id, deviceId: devReq.device_id }
    });
    return { success: true };
  }
}

module.exports = new UsersService();
