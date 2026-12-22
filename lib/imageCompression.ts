// Cloudinary 무료 플랜 이미지 1장 최대 허용 용량 (10 MiB = 10,485,760 bytes)
export const CLOUDINARY_MAX_BYTES = 10 * 1024 * 1024;

// 네트워크·메타데이터 여유를 둔 목표 압축 용량 (약 9.5 MiB)
const TARGET_COMPRESSED_BYTES = Math.floor(9.5 * 1024 * 1024);

// 4K(3840px) 및 Lightbox(2200px) 감상에 충분한 초기 최대 긴 변 해상도
const MAX_INITIAL_LONG_EDGE = 4800;

const SCALE_STEPS = [1, 0.85, 0.72, 0.6];
const QUALITY_STEPS = [0.92, 0.86, 0.8, 0.74];

export interface CompressionResult {
  file: File;
  wasCompressed: boolean;
  originalSize: number;
  finalSize: number;
}

function replaceWithJpgExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex <= 0) return `${filename}.jpg`;
  return `${filename.slice(0, dotIndex)}.jpg`;
}

function loadHtmlImage(file: File) {
  return new Promise((resolve: (img: HTMLImageElement) => void, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          '브라우저에서 변환할 수 없는 형식(RAW/HEIC 등)입니다. JPG, PNG, WebP 파일로 업로드해 주세요.'
        )
      );
    };

    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise((resolve: (blob: Blob | null) => void) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * 10MB 이하 파일은 원본 그대로 반환하고,
 * 10MB 초과 파일만 원본 비율을 유지한 채 9.5MB 이하의 고화질 JPEG로 자동 압축합니다.
 * (Canvas 변환 시 EXIF가 제거되므로, 반드시 extractExif 실행 이후에 호출해야 합니다.)
 */
export async function compressImageIfNeeded(file: File) {
  if (file.size <= CLOUDINARY_MAX_BYTES) {
    const untouched: CompressionResult = {
      file,
      wasCompressed: false,
      originalSize: file.size,
      finalSize: file.size,
    };
    return untouched;
  }

  const img = await loadHtmlImage(file);
  const naturalWidth = img.naturalWidth;
  const naturalHeight = img.naturalHeight;

  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error('이미지 해상도를 읽지 못했습니다.');
  }

  const longestEdge = Math.max(naturalWidth, naturalHeight);
  const baseScale =
    longestEdge > MAX_INITIAL_LONG_EDGE
      ? MAX_INITIAL_LONG_EDGE / longestEdge
      : 1;

  let lastBlob: Blob | null = null;

  for (const scaleFactor of SCALE_STEPS) {
    const totalScale = baseScale * scaleFactor;
    const targetWidth = Math.max(1, Math.round(naturalWidth * totalScale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * totalScale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('브라우저 이미지 압축 컨텍스트를 생성하지 못했습니다.');
    }

    // 투명 배경 PNG가 들어올 경우를 대비한 다크 배경 처리 후 고품질 리샘플링
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const quality of QUALITY_STEPS) {
      const blob = await canvasToJpegBlob(canvas, quality);
      if (!blob) continue;

      lastBlob = blob;

      if (blob.size <= TARGET_COMPRESSED_BYTES) {
        canvas.width = 0;
        canvas.height = 0;

        const compressedFile = new File(
          [blob],
          replaceWithJpgExtension(file.name),
          {
            type: 'image/jpeg',
            lastModified: file.lastModified,
          }
        );

        const done: CompressionResult = {
          file: compressedFile,
          wasCompressed: true,
          originalSize: file.size,
          finalSize: compressedFile.size,
        };
        return done;
      }
    }

    // 메모리 즉시 해제 후 다음 해상도 단계 시도
    canvas.width = 0;
    canvas.height = 0;
  }

  if (lastBlob && lastBlob.size <= CLOUDINARY_MAX_BYTES) {
    const fallbackFile = new File(
      [lastBlob],
      replaceWithJpgExtension(file.name),
      {
        type: 'image/jpeg',
        lastModified: file.lastModified,
      }
    );

    const fallbackResult: CompressionResult = {
      file: fallbackFile,
      wasCompressed: true,
      originalSize: file.size,
      finalSize: fallbackFile.size,
    };
    return fallbackResult;
  }

  throw new Error(
    '이미지가 너무 커서 10MB 이하로 줄이지 못했습니다. 해상도를 조금 낮춰 다시 시도해 주세요.'
  );
}