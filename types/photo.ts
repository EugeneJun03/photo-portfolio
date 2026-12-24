// 기본 주제(카테고리) 목록 및 화면 표시용 한글 라벨
export const PHOTO_CATEGORIES = [
  { value: 'street', label: '스냅 / 거리' },
  { value: 'landscape', label: '풍경' },
  { value: 'portrait', label: '인물' },
  { value: 'night', label: '야경' },
  { value: 'travel', label: '여행' },
  { value: 'etc', label: '기타' },
] as const;

export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number]['value'];

// series 테이블 타입
export interface Series {
  id: string;
  title: string;
  title_en?: string | null;
  slug: string;
  description: string | null;
  description_en?: string | null;
  cover_image_url: string | null;
  sort_order: number;
  created_at: string;
}

// photos 테이블 타입
export interface Photo {
  id: string;
  title: string | null;
  title_en?: string | null;
  caption: string | null;
  caption_en?: string | null;

  image_url: string;
  public_id: string;
  width: number;
  height: number;
  blur_data_url: string | null;

  series_id: string | null;
  category: string; // 기본값: PHOTO_CATEGORIES의 value
  tags: string[];
  tags_en?: string[];
  taken_at: string | null;
  location: string | null;
  location_en?: string | null;

  camera_make: string | null;
  camera_model: string | null;
  lens_model: string | null;
  focal_length: number | null;
  aperture: number | null;
  shutter_speed: string | null;
  iso: number | null;

  is_featured: boolean;
  sort_order: number;
  created_at: string;

  // 1) 기존 export interface Photo { ... } 안쪽에 아래 4줄 추가
  hero_crop_x?: number;
  hero_crop_y?: number;
  hero_crop_zoom?: number;
  hero_order?: number;
}

// Supabase에서 연작 정보까지 함께 조회(join)할 때 사용
export interface PhotoWithSeries extends Photo {
  series: Pick<Series, 'id' | 'title' | 'title_en' | 'slug'> | null;
}

// 새 연작/사진 추가(INSERT)할 때 사용 (자동 생성 컬럼은 제외/선택 처리)
export type SeriesInsert = Omit<Series, 'id' | 'created_at' | 'sort_order'> & {
  sort_order?: number;
};

export type PhotoInsert = Omit<
  Photo,
  'id' | 'created_at' | 'category' | 'tags' | 'is_featured' | 'sort_order'
> & {
  category?: string;
  tags?: string[];
  is_featured?: boolean;
  sort_order?: number;
};

// exifr 라이브러리로 사진 파일에서 자동 추출할 메타데이터 타입
export interface ExifData {
  taken_at: string | null;
  camera_make: string | null;
  camera_model: string | null;
  lens_model: string | null;
  focal_length: number | null;
  aperture: number | null;
  shutter_speed: string | null;
  iso: number | null;
}

// 메인 갤러리 필터 상태 타입
export interface PhotoFilters {
  year?: string | null;        // 예: "2026"
  category?: string | null;    // 예: "street"
  seriesId?: string | null;    // 연작 UUID
  cameraModel?: string | null; // 예: "ILCE-7M4"
  focalLength?: number | null; // 예: 35
  tag?: string | null;         // 예: "야경"
}

// 2) types/photo.ts 파일 맨 아래에 추가
export type HeroCardRatio = '3:4' | '4:5' | '1:1' | '4:3';

export interface SiteProfile {
  id: number;
  name: string;
  name_en?: string | null;
  role: string;
  role_en?: string | null;
  location: string;
  location_en?: string | null;
  headline: string;
  headline_en?: string | null;
  bio: string;
  bio_en?: string | null;
  instagram_handle: string;
  instagram_url: string;
  email: string;
  hero_card_ratio: HeroCardRatio;
  brand_title?: string;
  brand_subtitle?: string;
  avatar_url?: string | null;
  updated_at?: string;
}