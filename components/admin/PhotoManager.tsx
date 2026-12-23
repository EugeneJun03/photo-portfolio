'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { supabase } from '@/lib/supabase';
import { PHOTO_CATEGORIES, type Photo, type Series } from '@/types/photo';

interface EditFormState {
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
  sort_order: string;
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

function photoToForm(photo: Photo): EditFormState {
  return {
    title: photo.title ?? '',
    caption: photo.caption ?? '',
    category: photo.category || 'etc',
    series_id: photo.series_id ?? '',
    tagsInput: photo.tags.join(', '),
    location: photo.location ?? '',
    taken_at: toDateTimeLocal(photo.taken_at),
    camera_make: photo.camera_make ?? '',
    camera_model: photo.camera_model ?? '',
    lens_model: photo.lens_model ?? '',
    focal_length: photo.focal_length !== null ? String(photo.focal_length) : '',
    aperture: photo.aperture !== null ? String(photo.aperture) : '',
    shutter_speed: photo.shutter_speed ?? '',
    iso: photo.iso !== null ? String(photo.iso) : '',
    is_featured: photo.is_featured,
    sort_order: String(photo.sort_order ?? 0),
  };
}

export default function PhotoManager() {
  const [photos, setPhotos] = useState([] as Photo[]);
  const [seriesList, setSeriesList] = useState([] as Series[]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null as string | null);
  const [statusMessage, setStatusMessage] = useState(null as string | null);

  // 검색 및 필터
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [seriesFilter, setSeriesFilter] = useState('');

  // 삭제 및 수정 모달 상태
  const [deletingId, setDeletingId] = useState(null as string | null);
  const [editingPhoto, setEditingPhoto] = useState(null as Photo | null);
  const [form, setForm] = useState(null as EditFormState | null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null as string | null);

  async function loadData() {
    setLoading(true);
    setErrorMessage(null);

    const [photosResult, seriesResult] = await Promise.all([
      supabase
        .from('photos')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('series')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
    ]);

    if (photosResult.error) {
      setErrorMessage(
        `사진 목록을 불러오지 못했습니다: ${photosResult.error.message}`
      );
    } else {
      setPhotos((photosResult.data ?? []) as Photo[]);
    }

    if (!seriesResult.error) {
      setSeriesList((seriesResult.data ?? []) as Series[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!editingPhoto) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) {
        setEditingPhoto(null);
        setForm(null);
        setSaveError(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingPhoto, saving]);

  const seriesTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of seriesList) {
      map.set(s.id, s.title);
    }
    return map;
  }, [seriesList]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of PHOTO_CATEGORIES) {
      map.set(c.value, c.label);
    }
    return map;
  }, []);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return photos.filter((photo) => {
      if (categoryFilter && photo.category !== categoryFilter) return false;
      if (seriesFilter === '__none__' && photo.series_id !== null) return false;
      if (
        seriesFilter &&
        seriesFilter !== '__none__' &&
        photo.series_id !== seriesFilter
      ) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        photo.title,
        photo.caption,
        photo.location,
        photo.camera_model,
        photo.lens_model,
        photo.tags.join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [photos, searchQuery, categoryFilter, seriesFilter]);

  function openEditModal(photo: Photo) {
    setEditingPhoto(photo);
    setForm(photoToForm(photo));
    setSaveError(null);
    setStatusMessage(null);
  }

  function closeEditModal() {
    if (saving) return;
    setEditingPhoto(null);
    setForm(null);
    setSaveError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPhoto || !form) return;

    setSaving(true);
    setSaveError(null);
    setStatusMessage(null);

    const tags = form.tagsInput
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    const payload = {
      title: cleanText(form.title),
      caption: cleanText(form.caption),
      category: form.category || 'etc',
      series_id: form.series_id || null,
      tags,
      location: cleanText(form.location),
      taken_at: fromDateTimeLocal(form.taken_at),
      camera_make: cleanText(form.camera_make),
      camera_model: cleanText(form.camera_model),
      lens_model: cleanText(form.lens_model),
      focal_length: parseOptionalInt(form.focal_length),
      aperture: parseOptionalFloat(form.aperture),
      shutter_speed: cleanText(form.shutter_speed),
      iso: parseOptionalInt(form.iso),
      is_featured: form.is_featured,
      sort_order: parseOptionalInt(form.sort_order) ?? 0,
    };

    const { data, error } = await supabase
      .from('photos')
      .update(payload)
      .eq('id', editingPhoto.id)
      .select()
      .single();

    setSaving(false);

    if (error || !data) {
      setSaveError(`저장에 실패했습니다: ${error?.message ?? '알 수 없는 오류'}`);
      return;
    }

    const updated = data as Photo;
    setPhotos((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setEditingPhoto(null);
    setForm(null);
    setStatusMessage('사진 정보가 수정되었습니다.');
  }

  async function handleDelete(photo: Photo) {
    const label = photo.title ? `"${photo.title}"` : '이 사진';
    const confirmed = window.confirm(
      `${label}을(를) 완전히 삭제할까요?\n(Supabase DB 기록과 Cloudinary 서버 원본 이미지 파일이 함께 삭제되며 되돌릴 수 없습니다.)`
    );
    if (!confirmed) return;

    setDeletingId(photo.id);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        setDeletingId(null);
        setErrorMessage('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
        return;
      }

      const response = await fetch('/api/admin/delete-photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ photoId: photo.id }),
      });

      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; cloudinaryResult?: string; error?: string }
        | null;

      setDeletingId(null);

      if (!response.ok || !result?.ok) {
        setErrorMessage(
          result?.error ?? `삭제 요청에 실패했습니다 (HTTP ${response.status}).`
        );
        return;
      }

      setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
      setStatusMessage(
        result.cloudinaryResult === 'ok'
          ? 'DB 기록과 Cloudinary 서버 원본 이미지가 모두 삭제되었습니다.'
          : 'DB 기록이 삭제되었습니다. (Cloudinary 원본은 이미 삭제된 상태입니다.)'
      );
    } catch {
      setDeletingId(null);
      setErrorMessage('서버와 통신하는 중 오류가 발생했습니다.');
    }
  }

  const inputClass =
    'w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none';
  const labelClass = 'mb-1 block text-xs text-neutral-400';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-neutral-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 상단 검색 & 필터 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="제목, 장소, 카메라, 태그 검색..."
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 py-2 pr-3 pl-9 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="주제 필터"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-200 focus:border-neutral-500 focus:outline-none"
          >
            <option value="">모든 주제</option>
            {PHOTO_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>

          <select
            aria-label="연작 필터"
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value)}
            className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-200 focus:border-neutral-500 focus:outline-none"
          >
            <option value="">모든 연작</option>
            <option value="__none__">연작 없음</option>
            {seriesList.map((series) => (
              <option key={series.id} value={series.id}>
                {series.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-neutral-400">
            총 <strong className="text-white">{filteredPhotos.length}</strong>장
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-300 transition hover:border-neutral-600 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            새로고침
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/70 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-900/60 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* 사진 목록 그리드 */}
      {filteredPhotos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-800 py-20 text-center text-sm text-neutral-500">
          표시할 사진이 없습니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((photo) => {
            const isDeleting = deletingId === photo.id;
            const seriesName = photo.series_id
              ? seriesTitleMap.get(photo.series_id)
              : null;
            const categoryLabel =
              categoryLabelMap.get(photo.category) ?? photo.category;
            const exifSummary = [
              photo.camera_model,
              photo.focal_length !== null ? `${photo.focal_length}mm` : null,
              photo.aperture !== null ? `f/${photo.aperture}` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={photo.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/50"
              >
                <div className="relative flex h-48 items-center justify-center bg-neutral-950 p-2">
                  <img
                    src={getOptimizedImageUrl(photo.image_url, 600)}
                    alt={photo.title ?? '업로드된 사진'}
                    loading="lazy"
                    className="max-h-full w-auto max-w-full rounded object-contain"
                  />
                  {photo.is_featured && (
                    <span
                      title="대표 사진"
                      className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-semibold text-neutral-950"
                    >
                      <Star className="h-3 w-3 fill-current" />
                      대표
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-medium text-neutral-100">
                        {photo.title || '(제목 없음)'}
                      </h3>
                      <span className="shrink-0 rounded-full border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] text-neutral-400">
                        {categoryLabel}
                      </span>
                    </div>

                    {seriesName && (
                      <p className="truncate text-xs text-sky-400">
                        연작: {seriesName}
                      </p>
                    )}

                    {exifSummary && (
                      <p className="truncate font-mono text-[11px] text-neutral-500">
                        {exifSummary}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-neutral-800/80 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditModal(photo)}
                      disabled={isDeleting}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      수정
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(photo)}
                      disabled={isDeleting}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-950/70 disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      삭제
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 사진 정보 수정 모달 */}
      {editingPhoto && form && (
        <div
          data-lenis-prevent
          onClick={closeEditModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-5 sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between border-b border-neutral-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  사진 정보 수정
                </h2>
                <p className="text-xs text-neutral-400">
                  수정 후 저장하면 갤러리와 연작 페이지에 즉시 반영됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={saving}
                className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div className="flex max-h-52 items-center justify-center rounded-xl bg-neutral-950 p-2">
                <img
                  src={getOptimizedImageUrl(editingPhoto.image_url, 800)}
                  alt={editingPhoto.title ?? '수정 중인 사진'}
                  className="max-h-48 w-auto max-w-full rounded object-contain"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className={labelClass}>제목</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>주제(카테고리)</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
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
                    value={form.series_id}
                    onChange={(e) =>
                      setForm({ ...form, series_id: e.target.value })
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
                    value={form.taken_at}
                    onChange={(e) =>
                      setForm({ ...form, taken_at: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>장소</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>태그 (쉼표로 구분)</label>
                  <input
                    type="text"
                    value={form.tagsInput}
                    onChange={(e) =>
                      setForm({ ...form, tagsInput: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>설명 / 메모</label>
                <textarea
                  rows={2}
                  value={form.caption}
                  onChange={(e) =>
                    setForm({ ...form, caption: e.target.value })
                  }
                  className={inputClass}
                />
              </div>

              <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3.5">
                <p className="mb-2.5 text-[11px] font-medium tracking-wider text-neutral-500 uppercase">
                  EXIF Metadata
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <label className={labelClass}>제조사</label>
                    <input
                      type="text"
                      value={form.camera_make}
                      onChange={(e) =>
                        setForm({ ...form, camera_make: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>카메라 모델</label>
                    <input
                      type="text"
                      value={form.camera_model}
                      onChange={(e) =>
                        setForm({ ...form, camera_model: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className={labelClass}>렌즈 모델</label>
                    <input
                      type="text"
                      value={form.lens_model}
                      onChange={(e) =>
                        setForm({ ...form, lens_model: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelClass}>초점거리 (mm)</label>
                    <input
                      type="number"
                      value={form.focal_length}
                      onChange={(e) =>
                        setForm({ ...form, focal_length: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>조리개 (F)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={form.aperture}
                      onChange={(e) =>
                        setForm({ ...form, aperture: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelClass}>셔터스피드</label>
                    <input
                      type="text"
                      value={form.shutter_speed}
                      onChange={(e) =>
                        setForm({ ...form, shutter_speed: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>ISO</label>
                    <input
                      type="number"
                      value={form.iso}
                      onChange={(e) =>
                        setForm({ ...form, iso: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-28">
                    <label className={labelClass}>연작 내 순서</label>
                    <input
                      type="number"
                      value={form.sort_order}
                      onChange={(e) =>
                        setForm({ ...form, sort_order: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-300">
                    <input
                      type="checkbox"
                      checked={form.is_featured}
                      onChange={(e) =>
                        setForm({ ...form, is_featured: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-white"
                    />
                    대표 사진
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEditModal}
                    disabled={saving}
                    className="rounded-lg border border-neutral-700 px-4 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    변경 사항 저장
                  </button>
                </div>
              </div>

              {saveError && (
                <p className="text-xs text-red-400">{saveError}</p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}