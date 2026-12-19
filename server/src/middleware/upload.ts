import multer from 'multer';
import { BadRequestError } from '../utils/errors';

const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXCEL_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream', // Some browsers/tools send .xlsx as octet-stream; verified via extension + magic bytes
];
const ALLOWED_PRICE_LIST_MIME_TYPES = [
  ...ALLOWED_EXCEL_MIME_TYPES,
  'application/pdf',
  'application/x-pdf',
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_EXCEL_BYTES = 10 * 1024 * 1024; // 10 MB

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      cb(new BadRequestError('Only JPEG, PNG, and WEBP image files are allowed'));
      return;
    }
    cb(null, true);
  },
});

export const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EXCEL_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isXlsxExt = file.originalname.toLowerCase().endsWith('.xlsx');
    if (!isXlsxExt || !ALLOWED_EXCEL_MIME_TYPES.includes(file.mimetype)) {
      cb(new BadRequestError('Only valid .xlsx Excel files are allowed'));
      return;
    }
    cb(null, true);
  },
});

/**
 * Verifies file magic bytes to prevent spoofed executable/script uploads.
 */
export function verifyImageMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function verifyXlsxMagicBytes(buffer: Buffer): boolean {
  // .xlsx files are ZIP containers starting with PK\x03\x04
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

export function verifyPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export function verifyCsvTextBuffer(buffer: Buffer): boolean {
  if (buffer.length === 0) return false;
  // Reject binary executables / NUL bytes
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  for (const byte of sample) {
    if (byte === 0) return false;
  }
  return true;
}

export const priceListUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EXCEL_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const lower = file.originalname.toLowerCase();
    const validExt = lower.endsWith('.xlsx') || lower.endsWith('.pdf') || lower.endsWith('.csv');
    if (!validExt || !ALLOWED_PRICE_LIST_MIME_TYPES.includes(file.mimetype)) {
      cb(new BadRequestError('Only .xlsx, .csv, or .pdf price list files are allowed'));
      return;
    }
    cb(null, true);
  },
});
