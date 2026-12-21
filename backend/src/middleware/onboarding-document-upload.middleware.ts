import multer, { MulterError } from "multer";
import type { NextFunction, Request, Response } from "express";

const maximumFileSize = 5 * 1024 * 1024;
const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

class UnsupportedOnboardingDocumentTypeError extends Error {}

const parseOnboardingDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maximumFileSize,
    files: 1,
    fields: 0,
    parts: 1,
  },
  fileFilter: (_request, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new UnsupportedOnboardingDocumentTypeError());
      return;
    }
    callback(null, true);
  },
}).single("file");

function isSupportedFileSignature(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  return false;
}

export function receiveOnboardingDocument(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  parseOnboardingDocument(request, response, (error) => {
    if (error instanceof MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        response.status(413).json({ error: "File exceeds the 5 MB upload limit" });
        return;
      }
      response.status(400).json({ error: "Invalid multipart upload" });
      return;
    }

    if (error instanceof UnsupportedOnboardingDocumentTypeError) {
      response.status(415).json({ error: "Only PDF, JPEG, and PNG files are allowed" });
      return;
    }
    if (error) {
      next(error);
      return;
    }

    const file = request.file;
    if (!file) {
      response.status(400).json({ error: "A file with the field name 'file' is required" });
      return;
    }
    if (file.size === 0 || file.buffer.length === 0) {
      response.status(400).json({ error: "Uploaded file cannot be empty" });
      return;
    }
    if (!isSupportedFileSignature(file.mimetype, file.buffer)) {
      response.status(400).json({ error: "File content does not match its reported type" });
      return;
    }

    next();
  });
}
