'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  FolderPlus,
  Images,
  Layers,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { supabase } from '@/lib/supabase';
import type { Series, SeriesInsert } from '@/types/photo';

interface SimplePhoto {
  id: string;
  title: string | null;
  image_url: string;
  series_id: string | null;
}

interface SeriesEditForm {
  title: string;
  slug: string;
  description: string;
  cover_image_url: string;
  sort_order: string;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export default function SeriesManager() {
  const [seriesList, setSeriesList] = useState([] as Series[]);
  const [photos, setPhotos] = useState([] as SimplePhoto[]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null as string | null);
  const [statusMessage, setStatusMessage] = useState(null as string | null);

  // 새 연작 생성 폼 상태
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // 순서 이동 및 삭제 상태
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState(null as string | null);

  // 수정 모달 상태
  const [editingSeries, setEditingSeries] = useState(null as Series | null);
  const [editForm, setEditForm] = useState(null as SeriesEditForm | null);
  const [showAllCoverPhotos, setShowAllCoverPhotos] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null as string | null);

  async function loadData() {
    setLoading(true);
    setErrorMessage(null);

    const [seriesResult, photosResult] = await Promise.all([
      supabase
        .from('series')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('photos')
        .select('id, title, image_url, series_id')
        .order('sort_order', { ascending: true })
        .order('taken_at', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true }),
    ]);

    if (seriesResult.error) {
      setErrorMessage(
        `연작 목록을 불러오지 못했습니다: ${seriesResult.error.message}`
      );
    } else {
      setSeriesList((seriesResult.data ?? []) as Series[]);
    }

    if (!photosResult.error) {
      setPhotos((photosResult.data ?? []) as SimplePhoto[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  // ESC 키로 수정 모달 닫기
  useEffect(() => {
    if (!editingSeries) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !savingEdit) {
        setEditingSeries(null);
        setEditForm(null);
        setEditError(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingSeries, savingEdit]);

  const photosBySeries = useMemo(() => {
    const map = new Map<string, SimplePhoto[]>();
    for (const photo of photos) {
      if (!photo.series_id) continue;
      const list = map.get(photo.series_id) ?? [];
      list.push(photo);
      map.set(photo.series_id, list);
    }
    return map;
  }, [photos]);

  async function handleCreateSeries(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const title = newTitle.trim();
    const slug = sanitizeSlug(newSlug);

    if (!title || !slug) {
      setErrorMessage(
        '연작 제목과 영문 URL 슬러그(예: busan-winter)를 모두 입력해 주세요.'
      );
      return;
    }

    setCreating(true);

    const nextOrder =
      seriesList.length > 0
        ? Math.max(...seriesList.map((s) => s.sort_order ?? 0)) + 1
        : 0;

    const payload: SeriesInsert = {
      title,
      slug,
      description: cleanText(newDescription),
      cover_image_url: null,
      sort_order: nextOrder,
    };

    const { data, error } = await supabase
      .from('series')
      .insert(payload)
      .select()
      .single();

    setCreating(false);

    if (error || !data) {
      setErrorMessage(
        `연작 생성 실패: ${error?.message ?? '중복된 슬러그이거나 권한이 없습니다.'}`
      );
      return;
    }

    const created = data as Series;
    setSeriesList((prev) => [...prev, created]);
    setNewTitle('');
    setNewSlug('');
    setNewDescription('');
    setShowCreateForm(false);
    setStatusMessage(`"${created.title}" 연작이 생성되었습니다.`);
  }

  async function handleMoveOrder(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (
      reordering ||
      targetIdx < 0 ||
      targetIdx >= seriesList.length
    ) {
      return;
    }

    setReordering(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const reordered = [...seriesList];
    const temp = reordered[index];
    reordered[index] = reordered[targetIdx];
    reordered[targetIdx] = temp;

    const normalized = reordered.map((item, idx) => ({
      ...item,
      sort_order: idx,
    }));

    setSeriesList(normalized);

    const results = await Promise.all(
      normalized.map((item, idx) =>
        supabase.from('series').update({ sort_order: idx }).eq('id', item.id)
      )
    );

    setReordering(false);

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setErrorMessage(`순서 저장 실패: ${failed.error.message}`);
      void loadData();
      return;
    }

    setStatusMessage('연작 노출 순서가 변경되었습니다.');
  }

  function openEditModal(series: Series) {
    setEditingSeries(series);
    setEditForm({
      title: series.title ?? '',
      slug: series.slug ?? '',
      description: series.description ?? '',
      cover_image_url: series.cover_image_url ?? '',
      sort_order: String(series.sort_order ?? 0),
    });
    setShowAllCoverPhotos(false);
    setEditError(null);
    setStatusMessage(null);
  }

  function closeEditModal() {
    if (savingEdit) return;
    setEditingSeries(null);
    setEditForm(null);
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSeries || !editForm) return;

    const title = editForm.title.trim();
    const slug = sanitizeSlug(editForm.slug);

    if (!title || !slug) {
      setEditError(
        '연작 제목과 영문 소문자·숫자·하이픈(-) 형식의 슬러그를 입력해 주세요.'
      );
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    const parsedOrder = Number(editForm.sort_order.trim());
    const safeOrder = Number.isFinite(parsedOrder)
      ? Math.round(parsedOrder)
      : editingSeries.sort_order ?? 0;

    const payload = {
      title,
      slug,
      description: cleanText(editForm.description),
      cover_image_url: cleanText(editForm.cover_image_url),
      sort_order: safeOrder,
    };

    const { data, error } = await supabase
      .from('series')
      .update(payload)
      .eq('id', editingSeries.id)
      .select()
      .single();

    setSavingEdit(false);

    if (error || !data) {
      setEditError(
        `저장 실패: ${error?.message ?? '이미 사용 중인 슬러그이거나 권한 오류입니다.'}`
      );
      return;
    }

    const updated = data as Series;
    setSeriesList((prev) =>
      prev
        .map((item) => (item.id === updated.id ? updated : item))
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    );
    setEditingSeries(null);
    setEditForm(null);
    setStatusMessage(`"${updated.title}" 연작 정보가 업데이트되었습니다.`);
  }

  async function handleDeleteSeries(series: Series) {
    const belongingCount = (photosBySeries.get(series.id) ?? []).length;
    const confirmText =
      belongingCount > 0
        ? `"${series.title}" 연작을 삭제할까요?\n\n연작에 속해 있던 사진 ${belongingCount}장은 삭제되지 않고 '연작 없음' 상태로 갤러리에 안전하게 유지됩니다.`
        : `"${series.title}" 연작을 삭제할까요?`;

    if (!window.confirm(confirmText)) return;

    setDeletingId(series.id);
    setErrorMessage(null);
    setStatusMessage(null);

    // 소속 사진들의 series_id 연결을 먼저 해제해 사진 유실 및 외래키 오류 방지
    if (belongingCount > 0) {
      const { error: unlinkError } = await supabase
        .from('photos')
        .update({ series_id: null })
        .eq('series_id', series.id);

      if (unlinkError) {
        setDeletingId(null);
        setErrorMessage(
          `소속 사진 연결 해제 중 오류가 발생했습니다: ${unlinkError.message}`
        );
        return;
      }
    }

    const { error } = await supabase
      .from('series')
      .delete()
      .eq('id', series.id);

    setDeletingId(null);

    if (error) {
      setErrorMessage(`연작 삭제 실패: ${error.message}`);
      return;
    }

    setPhotos((prev) =>
      prev.map((p) => (p.series_id === series.id ? { ...p, series_id: null } : p))
    );
    setSeriesList((prev) => prev.filter((item) => item.id !== series.id));
    setStatusMessage(`"${series.title}" 연작이 삭제되었습니다.`);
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

  const editingSeriesPhotos = editingSeries
    ? photosBySeries.get(editingSeries.id) ?? []
    : [];
  const candidateCoverPhotos = showAllCoverPhotos
    ? photos
    : editingSeriesPhotos;

  return (
    <div className="space-y-5">
      {/* 상단 액션 바 및 새 연작 추가 토글 */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-neutral-300" />
              연작(Series) 관리 · 총 {seriesList.length}개
            </h2>
            <p className="mt-0.5 text-xs text-neutral-400">
              연작 제목, URL 슬러그, 소개글, 대표 커버 사진 및 노출 순서를 편집합니다.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-300 transition hover:border-neutral-600 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              새로고침
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setErrorMessage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200"
            >
              {showCreateForm ? (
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
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateSeries}
            className="mt-4 grid gap-3 border-t border-neutral-800 pt-4 sm:grid-cols-2"
          >
            <div>
              <label className={labelClass}>연작 제목</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="예: 부산의 겨울 바다"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>
                URL 슬러그 (영문 소문자·숫자·하이픈)
              </label>
              <input
                type="text"
                required
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="예: busan-winter-sea"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>연작 소개글 (선택)</label>
              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="연작 페이지 상단에 표시될 소개 문구"
                className={inputClass}
              />
            </div>
            <div className="flex justify-end sm:col-span-2">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-white disabled:opacity-50"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                연작 생성하기
              </button>
            </div>
          </form>
        )}
      </section>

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

      {/* 연작 카드 목록 */}
      {seriesList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-800 py-20 text-center text-sm text-neutral-500">
          아직 등록된 연작이 없습니다. 우측 상단의 <strong>새 연작 추가</strong> 버튼으로 첫 연작을 만들어 보세요.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {seriesList.map((series, index) => {
            const belongingPhotos = photosBySeries.get(series.id) ?? [];
            const fallbackCover = belongingPhotos[0]?.image_url ?? null;
            const activeCover = series.cover_image_url ?? fallbackCover;
            const isDeleting = deletingId === series.id;

            return (
              <article
                key={series.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/50"
              >
                {/* 상단 커버 미리보기 */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-neutral-950">
                  {activeCover ? (
                    <img
                      src={getOptimizedImageUrl(activeCover, 900)}
                      alt={series.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-xs text-neutral-600">
                      <Images className="h-6 w-6" />
                      <span>소속된 사진 없음</span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="rounded-full bg-neutral-950/85 px-2.5 py-1 font-mono text-[11px] text-neutral-200 backdrop-blur-sm">
                      #{String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="rounded-full bg-neutral-950/85 px-2.5 py-1 text-[10px] text-neutral-300 backdrop-blur-sm">
                      {series.cover_image_url ? '지정 커버' : '자동 커버 (첫 사진)'}
                    </span>
                  </div>

                  {/* 노출 순서 위·아래 이동 */}
                  <div className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-neutral-950/85 p-1 backdrop-blur-sm">
                    <button
                      type="button"
                      disabled={index === 0 || reordering}
                      onClick={() => void handleMoveOrder(index, -1)}
                      title="순서 위로"
                      className="rounded-full p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === seriesList.length - 1 || reordering}
                      onClick={() => void handleMoveOrder(index, 1)}
                      title="순서 아래로"
                      className="rounded-full p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 하단 텍스트 정보 및 액션 */}
                <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-white">
                        {series.title}
                      </h3>
                      <span className="shrink-0 rounded-full border border-neutral-800 bg-neutral-950 px-2.5 py-0.5 font-mono text-[11px] text-neutral-300">
                        {belongingPhotos.length}장
                      </span>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-xs text-neutral-500">
                      <span>/series/{series.slug}</span>
                      <Link
                        href={`/series/${series.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-0.5 text-neutral-400 transition hover:text-white"
                      >
                        열기
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>

                    {series.description ? (
                      <p className="line-clamp-2 pt-1 text-xs leading-relaxed text-neutral-400">
                        {series.description}
                      </p>
                    ) : (
                      <p className="pt-1 text-xs text-neutral-600">
                        등록된 소개글이 없습니다.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-neutral-800/80 pt-3">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => openEditModal(series)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-medium text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      수정 · 커버 지정
                    </button>

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleDeleteSeries(series)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-950/70 disabled:opacity-50"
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

      {/* 연작 수정 & 대표 커버 선택 모달 */}
      {editingSeries && editForm && (
        <div
          data-lenis-prevent
          onClick={closeEditModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-5 sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between border-b border-neutral-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  연작 정보 및 대표 커버 수정
                </h2>
                <p className="text-xs text-neutral-400">
                  슬러그를 변경하면 해당 연작의 공유 URL 주소도 함께 바뀝니다.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={savingEdit}
                className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>연작 제목</label>
                  <input
                    type="text"
                    required
                    value={editForm.title}
                    onChange={(e) =>
                      setEditForm({ ...editForm, title: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    URL 슬러그 (영문 소문자·숫자·하이픈)
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.slug}
                    onChange={(e) =>
                      setEditForm({ ...editForm, slug: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>연작 소개글</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  placeholder="이 연작의 주제나 촬영 배경을 적어보세요."
                  className={inputClass}
                />
              </div>

              <div className="w-36">
                <label className={labelClass}>정렬 순서 (낮을수록 앞)</label>
                <input
                  type="number"
                  value={editForm.sort_order}
                  onChange={(e) =>
                    setEditForm({ ...editForm, sort_order: e.target.value })
                  }
                  className={inputClass}
                />
              </div>

              {/* 대표 커버 사진 시각적 선택기 */}
              <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-neutral-200">
                      대표 커버 사진 선택
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      선택하지 않으면 이 연작의 첫 번째 사진이 자동으로 커버가 됩니다.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm({ ...editForm, cover_image_url: '' })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                        !editForm.cover_image_url
                          ? 'border-white bg-white font-semibold text-neutral-950'
                          : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      자동 (첫 사진)
                    </button>

                    {photos.length > editingSeriesPhotos.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllCoverPhotos((prev) => !prev)}
                        className="rounded-lg border border-neutral-800 px-2.5 py-1 text-[11px] text-neutral-400 transition hover:border-neutral-600 hover:text-neutral-200"
                      >
                        {showAllCoverPhotos
                          ? `이 연작 사진만 보기 (${editingSeriesPhotos.length})`
                          : `전체 사진에서 고르기 (${photos.length})`}
                      </button>
                    )}
                  </div>
                </div>

                {candidateCoverPhotos.length === 0 ? (
                  <p className="py-6 text-center text-xs text-neutral-500">
                    이 연작에 등록된 사진이 없습니다. 사진 관리 탭에서 사진을 이 연작으로 지정하거나 우측의 &lsquo;전체 사진에서 고르기&rsquo;를 눌러보세요.
                  </p>
                ) : (
                  <div className="grid max-h-56 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
                    {candidateCoverPhotos.map((photo) => {
                      const isSelected =
                        editForm.cover_image_url === photo.image_url;

                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() =>
                            setEditForm({
                              ...editForm,
                              cover_image_url: photo.image_url,
                            })
                          }
                          className={`group relative aspect-[4/3] overflow-hidden rounded-lg border bg-neutral-900 transition ${
                            isSelected
                              ? 'border-white ring-2 ring-white/50'
                              : 'border-neutral-800 hover:border-neutral-600'
                          }`}
                        >
                          <img
                            src={getOptimizedImageUrl(photo.image_url, 360)}
                            alt={photo.title ?? '커버 후보'}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          {isSelected && (
                            <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-neutral-950 shadow">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {editError && (
                <p className="text-xs text-red-400">{editError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={savingEdit}
                  className="rounded-lg border border-neutral-700 px-4 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
                >
                  {savingEdit && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  변경 사항 저장
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}