const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const env = require("../config/env");
const AppError = require("../utils/AppError");

const uploadDirectory = path.resolve(__dirname, "../../uploads/products");
const extensionByMime = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
const allowedMimeTypes = new Set(Object.keys(extensionByMime));

const storage = multer.diskStorage({
  destination(req, file, callback) {
    fs.mkdir(uploadDirectory, { recursive: true }, (error) => callback(error, uploadDirectory));
  },
  filename(req, file, callback) {
    callback(null, `${crypto.randomUUID()}${extensionByMime[file.mimetype] || ".bin"}`);
  }
});

const upload = multer({
  storage,
  limits: {
    files: 6,
    fileSize: env.UPLOAD_MAX_MB * 1024 * 1024
  },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(new AppError(400, "Only JPEG, PNG, and WebP images are allowed", "INVALID_IMAGE_TYPE"));
    }
    callback(null, true);
  }
});

function hasValidSignature(buffer, mimeType) {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === "image/webp") {
    return buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

async function removeFiles(files) {
  await Promise.all(files.map((file) => fs.promises.unlink(file.path).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  })));
}

function verifyImageSignatures(req, res, next) {
  const files = req.files || [];
  Promise.all(files.map(async (file) => {
    const handle = await fs.promises.open(file.path, "r");
    try {
      const buffer = Buffer.alloc(12);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      return hasValidSignature(buffer.subarray(0, bytesRead), file.mimetype);
    } finally {
      await handle.close();
    }
  }))
    .then(async (validSignatures) => {
      if (validSignatures.every(Boolean)) return next();
      await removeFiles(files);
      next(new AppError(400, "Uploaded file content does not match an allowed image type", "INVALID_IMAGE_SIGNATURE"));
    })
    .catch((error) => {
      removeFiles(files).then(() => next(error)).catch(next);
    });
}

function productImages(fieldName = "images") {
  return [upload.array(fieldName, 6), verifyImageSignatures];
}

module.exports = { productImages, verifyImageSignatures, hasValidSignature };
