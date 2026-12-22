export interface CloudinaryUploadResult {
  image_url: string;
  public_id: string;
  width: number;
  height: number;
}

/**
 * 브라우저에서 Cloudinary Unsigned Upload Preset으로 이미지를 업로드합니다.
 * 반환된 width, height는 원본 비율 계산(Masonry 그리드)에 사용됩니다.
 */
export async function uploadToCloudinary(
  file: File
): Promise<CloudinaryUploadResult> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error(
      '.env.local에 Cloudinary 환경 변수가 설정되지 않았습니다.'
    );
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData,
    }
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    const message =
      errorData?.error?.message ?? 'Cloudinary 업로드에 실패했습니다.';
    throw new Error(message);
  }

  const data = await response.json();

  return {
    image_url: data.secure_url as string,
    public_id: data.public_id as string,
    width: data.width as number,
    height: data.height as number,
  };
}

/**
 * Cloudinary URL에 자동 포맷(WebP/AVIF)·화질 최적화와 최대 가로폭 제한을 적용합니다.
 * c_limit 옵션을 사용해 원본 구도(비율)를 절대 자르지 않고 축소만 수행합니다.
 */
export function getOptimizedImageUrl(url: string, width: number): string {
  const marker = '/upload/';
  if (
    !url.includes('res.cloudinary.com') ||
    !url.includes(marker) ||
    url.includes('/upload/f_auto')
  ) {
    return url;
  }
  return url.replace(marker, `${marker}f_auto,q_auto,w_${width},c_limit/`);
}