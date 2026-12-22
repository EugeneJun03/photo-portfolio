import type { CSSProperties } from 'react';
import type { HeroCardRatio } from '@/types/photo';

export interface HeroRatioOption {
  value: HeroCardRatio;
  label: string;
  aspect: number;
}

export const HERO_RATIO_OPTIONS: HeroRatioOption[] = [
  { value: '3:4', label: '3 : 4 세로 카드 (부채꼴 추천)', aspect: 3 / 4 },
  { value: '4:5', label: '4 : 5 인화 프레임', aspect: 4 / 5 },
  { value: '1:1', label: '1 : 1 정방형 카드', aspect: 1 },
  { value: '4:3', label: '4 : 3 가로 카드', aspect: 4 / 3 },
];

export function normalizeHeroRatio(value: unknown): HeroCardRatio {
  if (value === '3:4' || value === '4:5' || value === '1:1' || value === '4:3') {
    return value;
  }
  return '3:4';
}

export function getHeroRatioAspect(ratio: HeroCardRatio): number {
  const found = HERO_RATIO_OPTIONS.find((opt) => opt.value === ratio);
  return found ? found.aspect : 3 / 4;
}

/**
 * 히어로 부채꼴의 모든 카드를 동일한 픽셀 크기로 통일합니다.
 */
export function getUnifiedHeroCardDimensions(
  ratio: HeroCardRatio,
  viewport: 'mobile' | 'tablet' | 'desktop'
): { w: number; h: number } {
  if (ratio === '4:5') {
    if (viewport === 'mobile') return { w: 144, h: 180 };
    if (viewport === 'tablet') return { w: 180, h: 225 };
    return { w: 212, h: 265 };
  }
  if (ratio === '1:1') {
    if (viewport === 'mobile') return { w: 152, h: 152 };
    if (viewport === 'tablet') return { w: 190, h: 190 };
    return { w: 224, h: 224 };
  }
  if (ratio === '4:3') {
    if (viewport === 'mobile') return { w: 172, h: 129 };
    if (viewport === 'tablet') return { w: 212, h: 159 };
    return { w: 244, h: 183 };
  }
  // 기본 3:4 세로 포토카드
  if (viewport === 'mobile') return { w: 138, h: 184 };
  if (viewport === 'tablet') return { w: 174, h: 232 };
  return { w: 204, h: 272 };
}

export function getHeroCropMetrics(
  photoWidth: number,
  photoHeight: number,
  ratio: HeroCardRatio,
  zoom: number
): { wRatio: number; hRatio: number } {
  const safeW = photoWidth > 0 ? photoWidth : 4;
  const safeH = photoHeight > 0 ? photoHeight : 3;
  const imgAspect = safeW / safeH;
  const cardAspect = getHeroRatioAspect(ratio);
  const clampedZoom = Math.min(
    3,
    Math.max(1, Number.isFinite(zoom) ? zoom : 1)
  );

  if (imgAspect >= cardAspect) {
    return {
      wRatio: (imgAspect / cardAspect) * clampedZoom,
      hRatio: clampedZoom,
    };
  }

  return {
    wRatio: clampedZoom,
    hRatio: (cardAspect / imgAspect) * clampedZoom,
  };
}

/**
 * 원본 비율을 찌그러뜨리지 않고 지정한 (cropX, cropY, zoom) 구도로 카드 프레임을 채웁니다.
 */
export function getHeroCroppedImageStyle(params: {
  photoWidth: number;
  photoHeight: number;
  ratio: HeroCardRatio;
  cropX?: number | null;
  cropY?: number | null;
  zoom?: number | null;
}): CSSProperties {
  const safeX = Math.min(
    100,
    Math.max(0, Number.isFinite(params.cropX) ? Number(params.cropX) : 50)
  );
  const safeY = Math.min(
    100,
    Math.max(0, Number.isFinite(params.cropY) ? Number(params.cropY) : 50)
  );
  const safeZoom = Math.min(
    3,
    Math.max(1, Number.isFinite(params.zoom) ? Number(params.zoom) : 1)
  );

  const { wRatio, hRatio } = getHeroCropMetrics(
    params.photoWidth,
    params.photoHeight,
    params.ratio,
    safeZoom
  );

  const rawLeft = -(wRatio - 1) * safeX;
  const rawTop = -(hRatio - 1) * safeY;
  const left = Math.abs(rawLeft) < 0.001 ? 0 : Number(rawLeft.toFixed(3));
  const top = Math.abs(rawTop) < 0.001 ? 0 : Number(rawTop.toFixed(3));

  return {
    position: 'absolute',
    width: `${Number((wRatio * 100).toFixed(3))}%`,
    height: `${Number((hRatio * 100).toFixed(3))}%`,
    maxWidth: 'none',
    maxHeight: 'none',
    left: `${left}%`,
    top: `${top}%`,
  };
}