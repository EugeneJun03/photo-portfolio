'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { extractExif } from '@/lib/exif';
import { buildEnglishPhotoFields } from '@/lib/translateClient';
import {
  CLOUDINARY_MAX_BYTES,
  compressImageIfNeeded,
} from '@/lib/imageCompression';
import { supabase } from '@/lib/supabase';
import {
  PHOTO_CATEGORIES,
  type PhotoInsert,
  type Series,
  type SeriesInsert,
} from '@/types/photo';

type UploadStatus = 'idle' | 'compressing' | 'uploading' | 'done' | 'error';

interface UploadItem {
  id: string;
  file: File;
  previewUrl: string;
  status: UploadStatus;
  errorMessage: string | null;
  exifLoading: boolean;
  compressedSize: number | null;
  // 입력 폼 필드
  title: string;
  caption: string;
  category: string;
  series_id: string;
  tagsInput: string;
  location: string;
  taken_at: string;
  camera_make: string;
  camera_model: string;
  lens_model: string;
  focal_length: string;
  aperture: string;
  shutter_speed: string;
  iso: string;
  is_featured: boolean;
}

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function cleanText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function parseOptionalFloat(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? Number(n.toFixed(1)) : null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PhotoUploader() {
  const fileInputRef = useRef(null as HTMLInputElement | null);
  const previewUrlsRef = useRef(new Set<string>());

  const [items, setItems] = useState([] as UploadItem[]);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState(null as string | null);

  // 연작 목록 & 빠른 생성 상태
  const [seriesList, setSeriesList] = useState([] as Series[]);
  const [showNewSeries, setShowNewSeries] = useState(false);
  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesSlug, setNewSeriesSlug] = useState('');
  const [newSeriesDesc, setNewSeriesDesc] = useState('');
  const [creatingSeries, setCreatingSeries] = useState(false);
  const [seriesMessage, setSeriesMessage] = useState(null as string | null);

  // 언마운트 시 미리보기 Blob URL 메모리 해제
  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  // Supabase에서 연작(Series) 목록 불러오기
  useEffect(() => {
    let ignore = false;

    async function loadSeries() {
      const { data, error } = await supabase
        .from('series')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (ignore) return;
      if (error) {
        setGlobalError(`연작 목록을 불러오지 못했습니다: ${error.message}`);
        return;
      }
      setSeriesList((data ?? []) as Series[]);
    }

    void loadSeries();
    return () => {
      ignore = true;
    };
  }, []);

  function updateItem(id: string, patch: Partial<UploadItem>) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  function clearCompleted() {
    setItems((prev) => {
      prev.forEach((item) => {
        if (item.status === 'done') {
          URL.revokeObjectURL(item.previewUrl);
          previewUrlsRef.current.delete(item.previewUrl);
        }
      });
      return prev.filter((item) => item.status !== 'done');
    });
  }

  async function addFiles(fileList: FileList | File[]) {
    setGlobalError(null);
    const imageFiles = Array.from(fileList).filter((file) =>
      file.type.startsWith('image/')
    );

    if (imageFiles.length === 0) {
      setGlobalError('이미지 파일(JPG, PNG, WebP 등)만 업로드할 수 있습니다.');
      return;
    }

    const newItems: UploadItem[] = imageFiles.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      return {
        id: crypto.randomUUID(),
        file,
        previewUrl,
        status: 'idle',
        errorMessage: null,
        exifLoading: true,
        compressedSize: null,
        title: '',
        caption: '',
        category: 'street',
        series_id: '',
        tagsInput: '',
        location: '',
        taken_at: '',
        camera_make: '',
        camera_model: '',
        lens_model: '',
        focal_length: '',
        aperture: '',
        shutter_speed: '',
        iso: '',
        is_featured: false,
      };
    });

    setItems((prev) => [...newItems, ...prev]);

    // 1단계: 압축이나 업로드 전에 원본 파일에서 EXIF 메타데이터를 먼저 추출
    await Promise.all(
      newItems.map(async (item) => {
        const exif = await extractExif(item.file);
        updateItem(item.id, {
          exifLoading: false,
          taken_at: toDateTimeLocal(exif.taken_at),
          camera_make: exif.camera_make ?? '',
          camera_model: exif.camera_model ?? '',
          lens_model: exif.lens_model ?? '',
          focal_length:
            exif.focal_length !== null ? String(exif.focal_length) : '',
          aperture: exif.aperture !== null ? String(exif.aperture) : '',
          shutter_speed: exif.shutter_speed ?? '',
          iso: exif.iso !== null ? String(exif.iso) : '',
        });
      })
    );
  }

  async function handleCreateSeries(e: React.FormEvent) {
    e.preventDefault();
    setSeriesMessage(null);
    const title = newSeriesTitle.trim();
    const slug = newSeriesSlug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!title || !slug) {
      setSeriesMessage(
        '연작 제목과 영문 슬러그(예: tokyo-night)를 모두 입력해 주세요.'
      );
      return;
    }

    setCreatingSeries(true);
    const payload: SeriesInsert = {
      title,
      slug,
      description: cleanText(newSeriesDesc),
      cover_image_url: null,
    };

    const { data, error } = await supabase
      .from('series')
      .insert(payload)
      .select()
      .single();

    setCreatingSeries(false);

    if (error || !data) {
      setSeriesMessage(`연작 생성 실패: ${error?.message ?? '알 수 없는 오류'}`);
      return;
    }

    const created = data as Series;
    setSeriesList((prev) => [created, ...prev]);
    setNewSeriesTitle('');
    setNewSeriesSlug('');
    setNewSeriesDesc('');
    setShowNewSeries(false);
    setSeriesMessage(`"${created.title}" 연작이 추가되었습니다.`);
  }

  async function uploadSingleItem(item: UploadItem) {
    try {
      let fileToUpload = item.file;

      // 2단계: 10MB 초과 파일만 원본 비율을 유지하며 고화질 압축
      if (item.file.size > CLOUDINARY_MAX_BYTES) {
        updateItem(item.id, { status: 'compressing', errorMessage: null });
        // 상태 문구가 화면에 먼저 그려지도록 한 프레임 양보
        await new Promise((resolve) => window.setTimeout(resolve, 20));

        const compressed = await compressImageIfNeeded(item.file);
        fileToUpload = compressed.file;

        updateItem(item.id, {
          compressedSize: compressed.wasCompressed
            ? compressed.finalSize
            : null,
        });
      }

      // 3단계: Cloudinary에 이미지 업로드
      updateItem(item.id, { status: 'uploading', errorMessage: null });
      const uploaded = await uploadToCloudinary(fileToUpload);

      // 4단계: 태그 파싱 및 미리 추출해 둔 EXIF와 함께 Supabase 저장
      const tags = item.tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

      const payload: PhotoInsert = {
        title: cleanText(item.title),
        caption: cleanText(item.caption),
        image_url: uploaded.image_url,
        public_id: uploaded.public_id,
        width: uploaded.width,
        height: uploaded.height,
        blur_data_url: null,
        series_id: item.series_id || null,
        category: item.category || 'etc',
        tags,
        taken_at: fromDateTimeLocal(item.taken_at),
        location: cleanText(item.location),
        camera_make: cleanText(item.camera_make),
        camera_model: cleanText(item.camera_model),
        lens_model: cleanText(item.lens_model),
        focal_length: parseOptionalInt(item.focal_length),
        aperture: parseOptionalFloat(item.aperture),
        shutter_speed: cleanText(item.shutter_speed),
        iso: parseOptionalInt(item.iso),
        is_featured: item.is_featured,
      };

      const enFields = await buildEnglishPhotoFields({
        title: payload.title,
        caption: payload.caption,
        location: payload.location,
        tags: payload.tags,
      });

      const { error } = await supabase
        .from('photos')
        .insert({ ...payload, ...enFields });
      if (error) {
        throw new Error(error.message);
      }

      updateItem(item.id, { status: 'done', errorMessage: null });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : '업로드 중 오류가 발생했습니다.';
      updateItem(item.id, { status: 'error', errorMessage: message });
    }
  }

  async function handleUploadAll() {
    const targets = items.filter(
      (item) => item.status === 'idle' || item.status === 'error'
    );
    if (targets.length === 0) return;

    setIsSubmitting(true);
    setGlobalError(null);
    for (const item of targets) {
      await uploadSingleItem(item);
    }
    setIsSubmitting(false);
  }

  const pendingCount = items.filter(
    (item) => item.status === 'idle' || item.status === 'error'
  ).length;
  const doneCount = items.filter((item) => item.status === 'done').length;
  const anyExifLoading = items.some((item) => item.exifLoading);

  const inputClass =
    'w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none';
  const labelClass = 'mb-1 block text-xs text-neutral-400';

  return (
    <div className="space-y-6">
      {/* 연작(Series) 빠른 추가 영역 */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-neutral-100">
              연작(Series) 관리
            </h2>
            <p className="text-xs text-neutral-400">
              등록된 연작 {seriesList.length}개
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowNewSeries((prev) => !prev);
              setSeriesMessage(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:bg-neutral-800"
          >
            {showNewSeries ? (
              <>
                <X className="h-3.5 w-3.5" /> 닫기
              </>
            ) : (
              <>
                <FolderPlus className="h-3.5 w-3.5" /> 새 연작 추가
              </>
            )}
          </button>
        </div>

        {showNewSeries && (
          <form
            onSubmit={handleCreateSeries}
            className="mt-4 grid gap-3 border-t border-neutral-800 pt-4 sm:grid-cols-2"
          >
            <div>
              <label className={labelClass}>연작 제목</label>
              <input
                type="text"
                value={newSeriesTitle}
                onChange={(e) => setNewSeriesTitle(e.target.value)}
                placeholder="예: 도쿄의 밤"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>URL 슬러그 (영문 소문자·하이픈)</label>
              <input
                type="text"
                value={newSeriesSlug}
                onChange={(e) => setNewSeriesSlug(e.target.value)}
                placeholder="예: tokyo-night"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>연작 소개 (선택)</label>
              <input
                type="text"
                value={newSeriesDesc}
                onChange={(e) => setNewSeriesDesc(e.target.value)}
                placeholder="이 연작에 대한 짧은 메모"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingSeries}
                className="inline-flex items-center gap-2 rounded-lg bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-white disabled:opacity-50"
              >
                {creatingSeries && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                연작 저장
              </button>
            </div>
          </form>
        )}

        {seriesMessage && (
          <p className="mt-3 text-xs text-neutral-300">{seriesMessage}</p>
        )}
      </section>

      {/* 드래그 앤 드롭 업로드 존 */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void addFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
          isDragging
            ? 'border-neutral-200 bg-neutral-800/70'
            : 'border-neutral-700 bg-neutral-900/40 hover:border-neutral-500 hover:bg-neutral-900/70'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            if (e.target.files?.length) {
              void addFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <Upload className="mx-auto mb-3 h-8 w-8 text-neutral-400" />
        <p className="text-sm font-medium text-neutral-100">
          사진을 이곳에 드래그하거나 클릭해서 선택하세요
        </p>
        <p className="mt-1 text-xs text-neutral-400">
          원본에서 EXIF를 먼저 추출하며, 10MB가 넘는 사진만 원본 비율 그대로 고화질 자동 압축해 업로드합니다.
        </p>
      </div>

      {globalError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/70 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{globalError}</span>
        </div>
      )}

      {/* 상단 액션 바 */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900/60 px-4 py-3">
          <p className="text-sm text-neutral-300">
            대기/실패 <strong className="text-white">{pendingCount}</strong>장 ·
            완료 <strong className="text-emerald-400">{doneCount}</strong>장
          </p>
          <div className="flex items-center gap-2">
            {doneCount > 0 && (
              <button
                type="button"
                onClick={clearCompleted}
                disabled={isSubmitting}
                className="rounded-lg border border-neutral-700 px-3 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800 disabled:opacity-50"
              >
                완료 항목 지우기
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleUploadAll()}
              disabled={isSubmitting || anyExifLoading || pendingCount === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
            >
              {anyExifLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  EXIF 추출 중...
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  처리 및 업로드 중...
                </>
              ) : (
                `선택한 ${pendingCount}장 저장하기`
              )}
            </button>
          </div>
        </div>
      )}

      {/* 업로드 대기 목록 카드 */}
      <div className="space-y-4">
        {items.map((item) => {
          const isBusy =
            item.status === 'compressing' || item.status === 'uploading';
          const locked = isBusy || item.status === 'done';
          const isOverLimit = item.file.size > CLOUDINARY_MAX_BYTES;

          return (
            <article
              key={item.id}
              className="grid gap-5 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4 lg:grid-cols-[260px_1fr]"
            >
              {/* 왼쪽: 원본 비율 유지 미리보기 */}
              <div className="flex flex-col gap-3">
                <div className="flex min-h-[180px] items-center justify-center overflow-hidden rounded-xl bg-neutral-950 p-2">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="max-h-64 w-auto max-w-full rounded object-contain"
                  />
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-xs font-medium text-neutral-200">
                      {item.file.name}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      {item.compressedSize !== null
                        ? `${formatFileSize(item.file.size)} → ${formatFileSize(
                            item.compressedSize
                          )} (고화질 압축)`
                        : formatFileSize(item.file.size)}
                      {item.exifLoading ? ' · EXIF 분석 중...' : ''}
                    </p>
                    {isOverLimit && item.compressedSize === null && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-amber-400/90">
                        <Sparkles className="h-3 w-3" />
                        10MB 초과 · 저장 시 자동 최적화
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    disabled={isBusy}
                    className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-red-400 disabled:opacity-40"
                    title="목록에서 제거"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* 상태 배지 */}
                {item.status === 'compressing' && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    원본 비율 유지 고화질 압축 중...
                  </p>
                )}
                {item.status === 'uploading' && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-sky-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Cloudinary 업로드 및 DB 저장 중...
                  </p>
                )}
                {item.status === 'done' && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    저장 완료
                  </p>
                )}
                {item.status === 'error' && (
                  <p className="inline-flex items-start gap-1.5 text-xs text-red-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{item.errorMessage ?? '저장 실패'}</span>
                  </p>
                )}
              </div>

              {/* 오른쪽: 분류 및 EXIF 편집 폼 */}
              <fieldset disabled={locked} className="space-y-4 disabled:opacity-70">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className={labelClass}>제목 (선택)</label>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        updateItem(item.id, { title: e.target.value })
                      }
                      placeholder="예: 비 오는 골목"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>주제(카테고리)</label>
                    <select
                      value={item.category}
                      onChange={(e) =>
                        updateItem(item.id, { category: e.target.value })
                      }
                      className={inputClass}
                    >
                      {PHOTO_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>연작(Series)</label>
                    <select
                      value={item.series_id}
                      onChange={(e) =>
                        updateItem(item.id, { series_id: e.target.value })
                      }
                      className={inputClass}
                    >
                      <option value="">연작 없음</option>
                      {seriesList.map((series) => (
                        <option key={series.id} value={series.id}>
                          {series.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>촬영 일시</label>
                    <input
                      type="datetime-local"
                      value={item.taken_at}
                      onChange={(e) =>
                        updateItem(item.id, { taken_at: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>장소 (선택)</label>
                    <input
                      type="text"
                      value={item.location}
                      onChange={(e) =>
                        updateItem(item.id, { location: e.target.value })
                      }
                      placeholder="예: 부산 광안리"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>태그 (쉼표로 구분)</label>
                    <input
                      type="text"
                      value={item.tagsInput}
                      onChange={(e) =>
                        updateItem(item.id, { tagsInput: e.target.value })
                      }
                      placeholder="예: 야경, 비, 흑백"
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* EXIF 자동 추출 값 (수동 수정 가능) */}
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3">
                  <p className="mb-2.5 text-[11px] font-medium tracking-wider text-neutral-500 uppercase">
                    EXIF Metadata (원본 기준 자동 추출 · 수정 가능)
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    <div>
                      <label className={labelClass}>제조사</label>
                      <input
                        type="text"
                        value={item.camera_make}
                        onChange={(e) =>
                          updateItem(item.id, { camera_make: e.target.value })
                        }
                        placeholder="SONY"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>카메라 모델</label>
                      <input
                        type="text"
                        value={item.camera_model}
                        onChange={(e) =>
                          updateItem(item.id, { camera_model: e.target.value })
                        }
                        placeholder="ILCE-7M4"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelClass}>렌즈 모델</label>
                      <input
                        type="text"
                        value={item.lens_model}
                        onChange={(e) =>
                          updateItem(item.id, { lens_model: e.target.value })
                        }
                        placeholder="FE 35mm F1.4 GM"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-1 lg:col-span-2">
                      <label className={labelClass}>초점거리 (mm)</label>
                      <input
                        type="number"
                        value={item.focal_length}
                        onChange={(e) =>
                          updateItem(item.id, { focal_length: e.target.value })
                        }
                        placeholder="35"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-1 lg:col-span-1">
                      <label className={labelClass}>조리개 (F)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={item.aperture}
                        onChange={(e) =>
                          updateItem(item.id, { aperture: e.target.value })
                        }
                        placeholder="1.8"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-1 lg:col-span-2">
                      <label className={labelClass}>셔터스피드</label>
                      <input
                        type="text"
                        value={item.shutter_speed}
                        onChange={(e) =>
                          updateItem(item.id, { shutter_speed: e.target.value })
                        }
                        placeholder="1/250"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-1 lg:col-span-1">
                      <label className={labelClass}>ISO</label>
                      <input
                        type="number"
                        value={item.iso}
                        onChange={(e) =>
                          updateItem(item.id, { iso: e.target.value })
                        }
                        placeholder="400"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className={labelClass}>설명 / 메모 (선택)</label>
                    <input
                      type="text"
                      value={item.caption}
                      onChange={(e) =>
                        updateItem(item.id, { caption: e.target.value })
                      }
                      placeholder="사진에 담고 싶었던 순간이나 기록"
                      className={inputClass}
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-300">
                    <input
                      type="checkbox"
                      checked={item.is_featured}
                      onChange={(e) =>
                        updateItem(item.id, { is_featured: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-white"
                    />
                    대표 사진
                  </label>
                </div>
              </fieldset>
            </article>
          );
        })}
      </div>
    </div>
  );
}