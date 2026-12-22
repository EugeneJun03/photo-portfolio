import exifr from 'exifr';
import type { ExifData } from '@/types/photo';

const EMPTY_EXIF: ExifData = {
  taken_at: null,
  camera_make: null,
  camera_model: null,
  lens_model: null,
  focal_length: null,
  aperture: null,
  shutter_speed: null,
  iso: null,
};

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseTakenAt(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

function formatShutterSpeed(value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  if (value >= 1) {
    return `${Number(value.toFixed(1))}"`;
  }
  return `1/${Math.round(1 / value)}`;
}

function parseIso(value: unknown): number | null {
  const rawIso = Array.isArray(value) ? value[0] : value;
  if (typeof rawIso !== 'number' || !Number.isFinite(rawIso)) {
    return null;
  }
  return Math.round(rawIso);
}

/**
 * 이미지 파일에서 카메라/렌즈 EXIF 메타데이터를 추출합니다.
 * EXIF 정보가 없거나 읽기에 실패해도 에러를 던지지 않고 null 값으로 반환합니다.
 */
export async function extractExif(file: File): Promise<ExifData> {
  try {
    const raw = await exifr.parse(file, {
      pick: [
        'DateTimeOriginal',
        'CreateDate',
        'Make',
        'Model',
        'LensModel',
        'FocalLength',
        'FNumber',
        'ExposureTime',
        'ISO',
      ],
    });

    if (!raw || typeof raw !== 'object') {
      return { ...EMPTY_EXIF };
    }

    return {
      taken_at: parseTakenAt(raw.DateTimeOriginal ?? raw.CreateDate),
      camera_make: cleanText(raw.Make),
      camera_model: cleanText(raw.Model),
      lens_model: cleanText(raw.LensModel),
      focal_length:
        typeof raw.FocalLength === 'number' && Number.isFinite(raw.FocalLength)
          ? Math.round(raw.FocalLength)
          : null,
      aperture:
        typeof raw.FNumber === 'number' && Number.isFinite(raw.FNumber)
          ? Number(raw.FNumber.toFixed(1))
          : null,
      shutter_speed: formatShutterSpeed(raw.ExposureTime),
      iso: parseIso(raw.ISO),
    };
  } catch (error) {
    console.warn('EXIF 추출 실패:', error);
    return { ...EMPTY_EXIF };
  }
}