const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const LOCAL_UPLOADS_DIR = path.join(__dirname, "../public/uploads");
const STORAGE_PROVIDER = process.env.STORAGE_PROVIDER || "local";
const JWT_SECRET = process.env.JWT_SECRET || "default_jwt_secret";

/**
 * SEC-011: Magic bytes file signature verification.
 * Prevents MIME type spoofing by reading the actual file header bytes
 * and comparing against known file signatures.
 */
const FILE_SIGNATURES = {
  jpeg: { bytes: [0xff, 0xd8, 0xff], mask: [0xff, 0xff, 0xff] },
  png: { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], mask: null },
  gif: { bytes: [0x47, 0x49, 0x46, 0x38], mask: null },
  webp: { bytes: [0x52, 0x49, 0x46, 0x46], mask: null },
};

function readFileSignature(buffer, length) {
  const sig = [];
  for (let i = 0; i < Math.min(buffer.length, length); i++) {
    sig.push(buffer[i]);
  }
  return sig;
}

/**
 * SEC-011: Verifies file content matches claimed MIME type via magic bytes.
 */
function verifyFileSignature(fileType, buffer) {
  const signatureChecks = {
    "image/jpeg": () => {
      const sig = readFileSignature(buffer, 3);
      return sig[0] === 0xff && sig[1] === 0xd8 && sig[2] === 0xff;
    },
    "image/png": () => {
      const sig = readFileSignature(buffer, 8);
      return (
        sig[0] === 0x89 &&
        sig[1] === 0x50 &&
        sig[2] === 0x4e &&
        sig[3] === 0x47 &&
        sig[4] === 0x0d &&
        sig[5] === 0x0a &&
        sig[6] === 0x1a &&
        sig[7] === 0x0a
      );
    },
    "image/gif": () => {
      const sig = readFileSignature(buffer, 6);
      return (
        sig[0] === 0x47 &&
        sig[1] === 0x49 &&
        sig[2] === 0x46 &&
        sig[3] === 0x38 &&
        (sig[4] === 0x37 || sig[4] === 0x39) &&
        sig[5] === 0x61
      );
    },
    "image/webp": () => {
      const sig = readFileSignature(buffer, 12);
      return (
        sig.length === 12 &&
        sig[0] === 0x52 &&
        sig[1] === 0x49 &&
        sig[2] === 0x46 &&
        sig[3] === 0x46 &&
        sig[8] === 0x57 &&
        sig[9] === 0x45 &&
        sig[10] === 0x42 &&
        sig[11] === 0x50
      );
    },
  };

  const checker = signatureChecks[fileType];
  if (!checker) return { matchesSignature: false };
  return { matchesSignature: checker() };
}

/**
 * Validates file parameters with MIME type + magic bytes verification
 */
function validateFile(fileType, fileSize, buffer) {
  const allowedTypes = ["image/webp", "image/png", "image/jpeg", "image/gif"];
  // 1. Check MIME type
  if (!allowedTypes.includes(fileType)) {
    return { valid: false, reason: "Invalid file type. Only WebP, PNG, JPEG, and GIF are allowed." };
  }
  // 2. Check size limit (5MB) against the ACTUAL buffer size
  const maxBytes = 5 * 1024 * 1024;
  const actualSize = buffer && buffer.length ? buffer.length : Number(fileSize || 0);
  if (actualSize > maxBytes) {
    return { valid: false, reason: "File too large. Maximum allowed size is 5MB." };
  }
  // 3. Check magic bytes / content signature (prevents MIME spoofing)
  if (buffer && buffer.length > 0) {
    const sigCheck = verifyFileSignature(fileType, buffer);
    if (!sigCheck.matchesSignature) {
      return {
        valid: false,
        reason: `File content does not match MIME type "${fileType}". File signature verification failed.`,
      };
    }
  }
  return { valid: true };
}

let s3Client = null;

if (STORAGE_PROVIDER === "s3" && process.env.R2_ACCOUNT_ID) {
  try {
    s3Client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  } catch (err) {
    console.error("Failed to initialize S3Client, falling back to local storage:", err.message);
    s3Client = null;
  }
}

// Ensure local uploads directory exists
if (!s3Client) {
  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  }
}

/**
 * Validates file parameters
 */
function validateFile(fileType, fileSize) {
  const allowedTypes = ["image/webp", "image/png", "image/jpeg", "image/gif"];
  if (!allowedTypes.includes(fileType)) {
    return { valid: false, reason: "Invalid file type. Only WebP, PNG, JPEG, and GIF are allowed." };
  }
  const maxBytes = 5 * 1024 * 1024; // 5MB limit
  if (fileSize > maxBytes) {
    return { valid: false, reason: "File too large. Maximum allowed size is 5MB." };
  }
  return { valid: true };
}

/**
 * Gets the public retrieval URL for an object key
 */
function getPublicUrl(fileKey) {
  if (s3Client && process.env.R2_PUBLIC_URL) {
    const publicUrl = process.env.R2_PUBLIC_URL.replace(/\/$/, "");
    return `${publicUrl}/${fileKey}`;
  }
  // Fallback relative path for local storage
  return `/uploads/${fileKey}`;
}

/**
 * Generates an upload authorization and path
 */
async function getSignedUploadUrl(fileName, fileType) {
  const ext = path.extname(fileName) || ".webp";
  const now = new Date();
  const datePath = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const uuid = crypto.randomUUID();
  const fileKey = `questions/${datePath}/${uuid}${ext}`;

  if (s3Client) {
    const bucketName = process.env.R2_BUCKET_NAME || "hiregrid-media";
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: fileKey,
      ContentType: fileType,
    });
    
    // Signed URL expires in 15 minutes
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 });
    return {
      provider: "s3",
      uploadUrl,
      key: fileKey,
      publicUrl: getPublicUrl(fileKey),
    };
  }

  // Local fallback: generate signed validation token to prevent unauthorized upload attempts
  const token = jwt.sign({ key: fileKey, purpose: "local-upload" }, JWT_SECRET, { expiresIn: "15m" });
  return {
    provider: "local",
    uploadUrl: `/api/storage/local-upload?token=${encodeURIComponent(token)}&key=${encodeURIComponent(fileKey)}`,
    key: fileKey,
    publicUrl: getPublicUrl(fileKey),
  };
}

/**
 * Deletes an object key from storage
 */
async function deleteFile(fileKey) {
  if (s3Client) {
    const bucketName = process.env.R2_BUCKET_NAME || "hiregrid-media";
    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: fileKey,
    });
    await s3Client.send(command);
    return true;
  }

  // Local filesystem delete with canonical path confinement (prevents path traversal)
  const uploadsResolved = path.resolve(LOCAL_UPLOADS_DIR);
  const localPath = path.resolve(uploadsResolved, fileKey);
  if (
    localPath !== uploadsResolved &&
    !localPath.startsWith(uploadsResolved + path.sep)
  ) {
    return false;
  }
  if (fs.existsSync(localPath)) {
    await fs.promises.unlink(localPath);
    return true;
  }
  return false;
}

module.exports = {
  validateFile,
  getPublicUrl,
  getSignedUploadUrl,
  deleteFile,
  LOCAL_UPLOADS_DIR
};
