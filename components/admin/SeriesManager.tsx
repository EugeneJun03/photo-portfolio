'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Images,
  Layers,
  Loader2,
  Move,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import { translateFieldsToEnglish } from '@/lib/translateClient';
import { supabase } from '@/lib/supabase';
import type { Series, SeriesInsert } from '@/types/photo';

interface SeriesPhoto {
  id: string;
  title: string | null;
  image_url: string;
  width: number;
  height: number;
  series_id: string | null;
  sort_order: number | null;
  taken_at: string | null;
  created_at: string;
}

interface SeriesEditForm {
  title: string;
  title_en: string;
  slug: string;
  description: string;
  description_en: string;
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

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * 연작 상세 페이지(/series/[slug])의 DB 정렬 조건과 동일하게 맞춘 비교 함수
 * (1순위: sort_order 오름차순 -> 2순위: taken_at 오름차순(null 마지막) -> 3순위: created_at 오름차순)
 */
function compareSeriesPhotos(a: SeriesPhoto, b: SeriesPhoto): number {
  const orderA = a.sort_order ?? 0;
  const orderB = b.sort_order ?? 0;
  if (orderA !== orderB) return orderA - orderB;

  if (a.taken_at && b.taken_at) {
    const diff =
      new Date(a.taken_at).getTime() - new Date(b.taken_at).getTime();
    if (diff !== 0) return diff;
  } else if (a.taken_at && !b.taken_at) {
    return -1;
  } else if (!a.taken_at && b.taken_at) {
    return 1;
  }

  return (
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export default function SeriesManager() {
  const [seriesList, setSeriesList] = useState([] as Series[]);
  const [photos, setPhotos] = useState([] as SeriesPhoto[]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null as string | null);
  const [statusMessage, setStatusMessage] = useState(null as string | null);

  // 새 연작 생성 폼 상태
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDescriptionEn, setNewDescriptionEn] = useState('');
  const [creating, setCreating] = useState(false);

  // 연작 자체 순서 이동 및 삭제 상태
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState(null as string | null);

  // 연작 기본 정보 & 커버 수정 모달 상태
  const [editingSeries, setEditingSeries] = useState(null as Series | null);
  const [editForm, setEditForm] = useState(null as SeriesEditForm | null);
  const [showAllCoverPhotos, setShowAllCoverPhotos] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [translatingEdit, setTranslatingEdit] = useState(false);
  const [editError, setEditError] = useState(null as string | null);

  // 연작 내 사진 순서 편집 모달 상태
  const [orderingSeries, setOrderingSeries] = useState(null as Series | null);
  const [sequencePhotos, setSequencePhotos] = useState([] as SeriesPhoto[]);
  const [initialPhotoIds, setInitialPhotoIds] = useState([] as string[]);
  const [sequenceCoverUrl, setSequenceCoverUrl] = useState('');
  const [initialCoverUrl, setInitialCoverUrl] = useState('');
  const [savingSequence, setSavingSequence] = useState(false);
  const [sequenceError, setSequenceError] = useState(null as string | null);
  const [showAddPhotosPanel, setShowAddPhotosPanel] = useState(false);
  const [addPhotoSearch, setAddPhotoSearch] = useState('');
  const [draggedIdx, setDraggedIdx] = useState(null as number | null);
  const [dragOverIdx, setDragOverIdx] = useState(null as number | null);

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
        .select(
          'id, title, image_url, width, height, series_id, sort_order, taken_at, created_at'
        )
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
      const loadedPhotos = ((photosResult.data ?? []) as SeriesPhoto[]).sort(
        compareSeriesPhotos
      );
      setPhotos(loadedPhotos);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  const photosBySeries = useMemo(() => {
    const map = new Map<string, SeriesPhoto[]>();
    for (const photo of photos) {
      if (!photo.series_id) continue;
      const list = map.get(photo.series_id) ?? [];
      list.push(photo);
      map.set(photo.series_id, list);
    }
    return map;
  }, [photos]);

  const seriesTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of seriesList) {
      map.set(s.id, s.title);
    }
    return map;
  }, [seriesList]);

  const hasSequenceChanges = useMemo(() => {
    if (!orderingSeries) return false;
    if (sequenceCoverUrl !== initialCoverUrl) return true;
    if (sequencePhotos.length !== initialPhotoIds.length) return true;
    return sequencePhotos.some((p, idx) => p.id !== initialPhotoIds[idx]);
  }, [
    orderingSeries,
    sequencePhotos,
    initialPhotoIds,
    sequenceCoverUrl,
    initialCoverUrl,
  ]);

  const availablePhotosToAdd = useMemo(() => {
    if (!orderingSeries) return [] as SeriesPhoto[];
    const inSequence = new Set(sequencePhotos.map((p) => p.id));
    const q = addPhotoSearch.trim().toLowerCase();

    return photos.filter((p) => {
      if (inSequence.has(p.id)) return false;
      if (!q) return true;
      return (p.title ?? '').toLowerCase().includes(q);
    });
  }, [orderingSeries, photos, sequencePhotos, addPhotoSearch]);

  const closeSequenceModal = useCallback(() => {
    if (savingSequence) return;
    if (
      hasSequenceChanges &&
      !window.confirm(
        '저장하지 않은 사진 순서 변경 사항이 있습니다. 저장하지 않고 닫을까요?'
      )
    ) {
      return;
    }
    setOrderingSeries(null);
    setSequencePhotos([]);
    setInitialPhotoIds([]);
    setSequenceError(null);
    setShowAddPhotosPanel(false);
    setAddPhotoSearch('');
    setDraggedIdx(null);
    setDragOverIdx(null);
  }, [savingSequence, hasSequenceChanges]);

  // ESC 키로 열려 있는 모달 닫기
  useEffect(() => {
    if (!editingSeries && !orderingSeries) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (editingSeries && !savingEdit) {
        setEditingSeries(null);
        setEditForm(null);
        setEditError(null);
      } else if (orderingSeries) {
        closeSequenceModal();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingSeries, savingEdit, orderingSeries, closeSequenceModal]);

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

    let autoTitleEn = cleanText(newTitleEn);
    let autoDescEn = cleanText(newDescriptionEn);
    let translationFailed = false;
    if (!autoTitleEn || (newDescription.trim() && !autoDescEn)) {
      try {
        const tr = await translateFieldsToEnglish({
          title,
          description: newDescription,
        });
        autoTitleEn = autoTitleEn || cleanText(tr.title ?? '');
        autoDescEn = autoDescEn || cleanText(tr.description ?? '');
      } catch {
        translationFailed = true;
      }
    }

    const nextOrder =
      seriesList.length > 0
        ? Math.max(...seriesList.map((s) => s.sort_order ?? 0)) + 1
        : 0;

    const payload: SeriesInsert = {
      title,
      title_en: autoTitleEn,
      slug,
      description: cleanText(newDescription),
      description_en: autoDescEn,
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
    setNewTitleEn('');
    setNewSlug('');
    setNewDescription('');
    setNewDescriptionEn('');
    setShowCreateForm(false);
    setStatusMessage(
      translationFailed
        ? `"${created.title}" 연작이 생성되었지만 영문 자동 번역에 실패했습니다.`
        : `"${created.title}" 연작이 생성되었습니다.`
    );
  }

  async function handleMoveSeriesOrder(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (reordering || targetIdx < 0 || targetIdx >= seriesList.length) {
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
      title_en: series.title_en ?? '',
      slug: series.slug ?? '',
      description: series.description ?? '',
      description_en: series.description_en ?? '',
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
      : (editingSeries.sort_order ?? 0);

    const payload = {
      title,
      title_en: cleanText(editForm.title_en),
      slug,
      description: cleanText(editForm.description),
      description_en: cleanText(editForm.description_en),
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
      prev.map((p) =>
        p.series_id === series.id ? { ...p, series_id: null } : p
      )
    );
    setSeriesList((prev) => prev.filter((item) => item.id !== series.id));
    setStatusMessage(`"${series.title}" 연작이 삭제되었습니다.`);
  }

  // --- 연작 내 사진 순서 편집 모달 관련 함수 ---
  function openSequenceModal(series: Series) {
    const belonging = [...(photosBySeries.get(series.id) ?? [])].sort(
      compareSeriesPhotos
    );
    const cover = series.cover_image_url ?? '';

    setOrderingSeries(series);
    setSequencePhotos(belonging);
    setInitialPhotoIds(belonging.map((p) => p.id));
    setSequenceCoverUrl(cover);
    setInitialCoverUrl(cover);
    setSequenceError(null);
    setShowAddPhotosPanel(belonging.length === 0);
    setAddPhotoSearch('');
    setDraggedIdx(null);
    setDragOverIdx(null);
    setStatusMessage(null);
  }

  function movePhotoToIndex(fromIdx: number, toIdx: number) {
    setSequencePhotos((prev) => {
      if (
        fromIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx < 0 ||
        toIdx >= prev.length ||
        fromIdx === toIdx
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }

  function handleSortSequenceByDate(direction: 'asc' | 'desc') {
    setSequencePhotos((prev) => {
      const sorted = [...prev].sort((a, b) => {
        const timeA = a.taken_at
          ? new Date(a.taken_at).getTime()
          : new Date(a.created_at).getTime();
        const timeB = b.taken_at
          ? new Date(b.taken_at).getTime()
          : new Date(b.created_at).getTime();
        return direction === 'asc' ? timeA - timeB : timeB - timeA;
      });
      return sorted;
    });
  }

  function handleResetSequence() {
    if (!orderingSeries) return;
    const belonging = [...(photosBySeries.get(orderingSeries.id) ?? [])].sort(
      compareSeriesPhotos
    );
    setSequencePhotos(belonging);
    setSequenceCoverUrl(initialCoverUrl);
  }

  function handleAddPhotoToSequence(photo: SeriesPhoto) {
    setSequencePhotos((prev) => {
      if (prev.some((p) => p.id === photo.id)) return prev;
      return [...prev, photo];
    });
  }

  function handleRemovePhotoFromSequence(photo: SeriesPhoto) {
    setSequencePhotos((prev) => prev.filter((p) => p.id !== photo.id));
    if (sequenceCoverUrl === photo.image_url) {
      setSequenceCoverUrl('');
    }
  }

  async function handleSaveSequence() {
    if (!orderingSeries) return;

    setSavingSequence(true);
    setSequenceError(null);

    const currentIdSet = new Set(sequencePhotos.map((p) => p.id));
    const removedIds = initialPhotoIds.filter((id) => !currentIdSet.has(id));

    // 1) 현재 연작에 포함된 사진들에 1, 2, 3... 순서와 series_id 부여
    const updatePromises = sequencePhotos.map((photo, idx) =>
      supabase
        .from('photos')
        .update({
          series_id: orderingSeries.id,
          sort_order: idx + 1,
        })
        .eq('id', photo.id)
    );

    // 2) 연작에서 제외한 사진들은 series_id 해제
    const unlinkPromises = removedIds.map((id) =>
      supabase
        .from('photos')
        .update({
          series_id: null,
          sort_order: 0,
        })
        .eq('id', id)
    );

    const photoResults = await Promise.all([
      ...updatePromises,
      ...unlinkPromises,
    ]);
    const failedPhoto = photoResults.find((r) => r.error);

    if (failedPhoto?.error) {
      setSavingSequence(false);
      setSequenceError(
        `사진 순서 저장 중 오류가 발생했습니다: ${failedPhoto.error.message}`
      );
      return;
    }

    // 3) 대표 커버 지정 상태가 바뀌었다면 series 테이블에도 반영
    const nextCover = cleanText(sequenceCoverUrl);
    if (sequenceCoverUrl !== initialCoverUrl) {
      const { error: coverError } = await supabase
        .from('series')
        .update({ cover_image_url: nextCover })
        .eq('id', orderingSeries.id);

      if (coverError) {
        setSavingSequence(false);
        setSequenceError(
          `사진 순서는 저장되었으나 대표 커버 업데이트에 실패했습니다: ${coverError.message}`
        );
        return;
      }

      setSeriesList((prev) =>
        prev.map((s) =>
          s.id === orderingSeries.id ? { ...s, cover_image_url: nextCover } : s
        )
      );
    }

    // 4) 로컬 상태 즉시 동기화
    const orderMap = new Map<string, number>();
    sequencePhotos.forEach((p, idx) => {
      orderMap.set(p.id, idx + 1);
    });
    const removedSet = new Set(removedIds);

    setPhotos((prev) => {
      const updated = prev.map((p) => {
        if (orderMap.has(p.id)) {
          return {
            ...p,
            series_id: orderingSeries.id,
            sort_order: orderMap.get(p.id) ?? 1,
          };
        }
        if (removedSet.has(p.id)) {
          return {
            ...p,
            series_id: null,
            sort_order: 0,
          };
        }
        return p;
      });
      return updated.sort(compareSeriesPhotos);
    });

    const savedTitle = orderingSeries.title;
    const savedCount = sequencePhotos.length;

    setSavingSequence(false);
    setOrderingSeries(null);
    setSequencePhotos([]);
    setInitialPhotoIds([]);
    setShowAddPhotosPanel(false);
    setAddPhotoSearch('');
    setStatusMessage(
      `"${savedTitle}" 연작의 사진 순서(${savedCount}장)가 저장되어 사이트에 반영되었습니다.`
    );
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
    ? (photosBySeries.get(editingSeries.id) ?? [])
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
              연작별 사진 전시 순서, 대표 커버, 제목·소개글 및 연작 노출 순서를 관리합니다.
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
                      {series.cover_image_url
                        ? '지정 커버'
                        : '자동 커버 (01번 사진)'}
                    </span>
                  </div>

                  {/* 연작 목록 노출 순서 위·아래 이동 */}
                  <div className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-neutral-950/85 p-1 backdrop-blur-sm">
                    <button
                      type="button"
                      disabled={index === 0 || reordering}
                      onClick={() => void handleMoveSeriesOrder(index, -1)}
                      title="연작 순서 위로"
                      className="rounded-full p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === seriesList.length - 1 || reordering}
                      onClick={() => void handleMoveSeriesOrder(index, 1)}
                      title="연작 순서 아래로"
                      className="rounded-full p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 하단 텍스트 정보, 현재 시퀀스 미니 스트립 & 액션 */}
                <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                  <div className="space-y-3">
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
                        <p className="line-clamp-2 pt-0.5 text-xs leading-relaxed text-neutral-400">
                          {series.description}
                        </p>
                      ) : (
                        <p className="pt-0.5 text-xs text-neutral-600">
                          등록된 소개글이 없습니다.
                        </p>
                      )}
                    </div>

                    {/* 현재 사진 순서 미리보기 스트립 (클릭 시 순서 편집 모달 열기) */}
                    {belongingPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openSequenceModal(series)}
                        title="클릭하여 사진 순서 편집"
                        className="group flex w-full items-center gap-1.5 rounded-xl border border-neutral-800/90 bg-neutral-950/70 p-2 text-left transition hover:border-neutral-600"
                      >
                        <div className="flex flex-1 items-center gap-1.5 overflow-hidden">
                          {belongingPhotos.slice(0, 6).map((photo, pIdx) => (
                            <div
                              key={photo.id}
                              className="relative h-10 w-10 shrink-0 overflow-hidden rounded border border-neutral-800 bg-neutral-900"
                            >
                              <img
                                src={getOptimizedImageUrl(photo.image_url, 160)}
                                alt={photo.title ?? `#${pIdx + 1}`}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute bottom-0 left-0 bg-black/75 px-1 font-mono text-[9px] text-neutral-200">
                                {String(pIdx + 1).padStart(2, '0')}
                              </span>
                            </div>
                          ))}
                          {belongingPhotos.length > 6 && (
                            <span className="pl-1 font-mono text-[11px] text-neutral-400">
                              +{belongingPhotos.length - 6}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 pr-1 text-[11px] text-neutral-400 transition group-hover:text-white">
                          순서 변경 →
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800/80 pt-3">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => openSequenceModal(series)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
                    >
                      <Move className="h-3.5 w-3.5" />
                      사진 순서 편집
                    </button>

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => openEditModal(series)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-medium text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      정보 · 커버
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

      {/* 1) 연작 내 사진 순서 & 구성 편집 모달 */}
      {orderingSeries && (
        <div
          data-lenis-prevent
          onClick={closeSequenceModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 shadow-2xl"
          >
            {/* 모달 헤더 */}
            <div className="flex items-start justify-between gap-4 border-b border-neutral-800 px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    {orderingSeries.title} — 사진 순서 편집
                  </h2>
                  <span className="rounded-full border border-neutral-700 bg-neutral-950 px-2.5 py-0.5 font-mono text-[11px] text-neutral-300">
                    {sequencePhotos.length}장
                  </span>
                  {hasSequenceChanges && (
                    <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                      변경됨 · 저장 필요
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-neutral-400">
                  카드를 마우스로 드래그하거나 하단 화살표로 순서를 배치하세요. 별(★) 아이콘을 누르면 대표 커버도 바로 지정할 수 있습니다.
                </p>
              </div>

              <button
                type="button"
                onClick={closeSequenceModal}
                disabled={savingSequence}
                className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 모달 툴바 (촬영일 정렬 / 초기화 / 사진 추가 패널 토글) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 bg-neutral-950/50 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={sequencePhotos.length < 2 || savingSequence}
                  onClick={() => handleSortSequenceByDate('asc')}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-300 transition hover:border-neutral-600 hover:text-white disabled:opacity-40"
                >
                  <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                  촬영일 오래된 순
                </button>
                <button
                  type="button"
                  disabled={sequencePhotos.length < 2 || savingSequence}
                  onClick={() => handleSortSequenceByDate('desc')}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-300 transition hover:border-neutral-600 hover:text-white disabled:opacity-40"
                >
                  <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                  촬영일 최신순
                </button>

                {hasSequenceChanges && (
                  <button
                    type="button"
                    disabled={savingSequence}
                    onClick={handleResetSequence}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-300 transition hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    원래대로
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowAddPhotosPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  showAddPhotosPanel
                    ? 'border-white bg-white text-neutral-950'
                    : 'border-neutral-700 bg-neutral-900 text-neutral-200 hover:bg-neutral-800'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                보관함에서 사진 추가 ({availablePhotosToAdd.length})
              </button>
            </div>

            {/* 스크롤 본문 영역 */}
            <div
              data-lenis-prevent
              className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6"
            >
              {/* 보관함에서 이 연작으로 사진 추가하는 접이식 패널 */}
              {showAddPhotosPanel && (
                <section className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-neutral-200">
                        이 연작에 사진 추가하기
                      </h3>
                      <p className="text-[11px] text-neutral-500">
                        클릭하면 현재 연작의 맨 마지막 순서로 추가됩니다.
                      </p>
                    </div>

                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                      <input
                        type="text"
                        value={addPhotoSearch}
                        onChange={(e) => setAddPhotoSearch(e.target.value)}
                        placeholder="사진 제목 검색..."
                        className="w-full rounded-lg border border-neutral-800 bg-neutral-900 py-1.5 pr-2.5 pl-8 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {availablePhotosToAdd.length === 0 ? (
                    <p className="py-4 text-center text-xs text-neutral-500">
                      추가할 수 있는 사진이 없습니다.
                    </p>
                  ) : (
                    <div className="grid max-h-48 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-5 md:grid-cols-6">
                      {availablePhotosToAdd.map((photo) => {
                        const otherSeriesName =
                          photo.series_id &&
                          photo.series_id !== orderingSeries.id
                            ? seriesTitleMap.get(photo.series_id)
                            : null;

                        return (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => handleAddPhotoToSequence(photo)}
                            className="group flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900 text-left transition hover:border-white"
                          >
                            <div className="relative aspect-[4/3] w-full bg-neutral-950 p-1">
                              <img
                                src={getOptimizedImageUrl(photo.image_url, 300)}
                                alt={photo.title ?? '보관함 사진'}
                                loading="lazy"
                                className="h-full w-full object-contain"
                              />
                              <span className="absolute right-1 bottom-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-950 opacity-0 transition group-hover:opacity-100">
                                + 추가
                              </span>
                            </div>
                            <div className="w-full px-2 py-1.5">
                              <p className="truncate text-[11px] text-neutral-200">
                                {photo.title || '(제목 없음)'}
                              </p>
                              <p className="truncate text-[10px] text-neutral-500">
                                {otherSeriesName
                                  ? `현재: ${otherSeriesName}`
                                  : '미분류'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* 현재 연작 사진 시퀀스 그리드 */}
              {sequencePhotos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-800 py-16 text-center">
                  <p className="text-sm text-neutral-400">
                    이 연작에 포함된 사진이 없습니다.
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    위의 <strong>보관함에서 사진 추가</strong> 패널에서 사진을 골라 담아보세요.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                  {sequencePhotos.map((photo, idx) => {
                    const isExplicitCover =
                      sequenceCoverUrl === photo.image_url;
                    const isAutoCover = !sequenceCoverUrl && idx === 0;
                    const isDragging = draggedIdx === idx;
                    const isDragTarget =
                      dragOverIdx === idx &&
                      draggedIdx !== null &&
                      draggedIdx !== idx;

                    const orientationLabel =
                      photo.height > photo.width
                        ? '세로'
                        : photo.width > photo.height
                        ? '가로'
                        : '1:1';
                    const dateStr = formatShortDate(photo.taken_at);

                    return (
                      <div
                        key={photo.id}
                        draggable={!savingSequence}
                        onDragStart={(e) => {
                          setDraggedIdx(idx);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverIdx !== idx) {
                            setDragOverIdx(idx);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggedIdx !== null && draggedIdx !== idx) {
                            movePhotoToIndex(draggedIdx, idx);
                          }
                          setDraggedIdx(null);
                          setDragOverIdx(null);
                        }}
                        onDragEnd={() => {
                          setDraggedIdx(null);
                          setDragOverIdx(null);
                        }}
                        className={`flex cursor-grab flex-col overflow-hidden rounded-xl border bg-neutral-950 transition active:cursor-grabbing ${
                          isDragTarget
                            ? 'scale-[1.02] border-white ring-2 ring-white/60'
                            : isDragging
                            ? 'border-neutral-700 opacity-45'
                            : 'border-neutral-800 hover:border-neutral-600'
                        }`}
                      >
                        {/* 썸네일 영역 (원본 비율 확인용 object-contain) */}
                        <div className="relative flex aspect-[4/3] items-center justify-center bg-neutral-900/90 p-2">
                          <img
                            src={getOptimizedImageUrl(photo.image_url, 500)}
                            alt={photo.title ?? `순서 ${idx + 1}`}
                            draggable={false}
                            loading="lazy"
                            className="max-h-full w-auto max-w-full rounded-[2px] object-contain"
                          />

                          {/* 좌측 상단 순서 번호 배지 */}
                          <span
                            className={`absolute top-2 left-2 rounded-md px-2 py-0.5 font-mono text-xs font-bold shadow ${
                              idx === 0
                                ? 'bg-white text-neutral-950'
                                : 'bg-neutral-950/85 text-neutral-100 backdrop-blur-sm'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          {/* 우측 상단 비율 배지 & 대표 커버 지정 버튼 */}
                          <div className="absolute top-2 right-2 flex items-center gap-1">
                            <span className="rounded bg-neutral-950/80 px-1.5 py-0.5 font-mono text-[10px] text-neutral-300 backdrop-blur-sm">
                              {orientationLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSequenceCoverUrl(
                                  isExplicitCover ? '' : photo.image_url
                                )
                              }
                              title={
                                isExplicitCover
                                  ? '지정 커버 해제 (01번 자동 커버로 전환)'
                                  : '이 사진을 연작 대표 커버로 지정'
                              }
                              className={`rounded p-1 transition ${
                                isExplicitCover
                                  ? 'bg-amber-400 text-neutral-950'
                                  : 'bg-neutral-950/80 text-neutral-400 hover:text-white'
                              }`}
                            >
                              <Star
                                className={`h-3 w-3 ${
                                  isExplicitCover ? 'fill-current' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {/* 하단 커버 상태 표시 */}
                          {(isExplicitCover || isAutoCover) && (
                            <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-medium text-amber-300 backdrop-blur-sm">
                              {isExplicitCover ? '★ 지정 커버' : '자동 커버 (첫 장면)'}
                            </span>
                          )}
                        </div>

                        {/* 사진 제목 & 촬영일 */}
                        <div className="px-3 pt-2.5 pb-2">
                          <p className="truncate text-xs font-medium text-neutral-100">
                            {photo.title || '(제목 없음)'}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-neutral-500">
                            {dateStr ?? '촬영일 정보 없음'}
                          </p>
                        </div>

                        {/* 하단 순서 이동 컨트롤 바 */}
                        <div className="mt-auto flex items-center justify-between border-t border-neutral-800/80 bg-neutral-900/50 px-2 py-1.5">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0 || savingSequence}
                              onClick={() => movePhotoToIndex(idx, 0)}
                              title="맨 앞으로 보내기"
                              className="rounded px-1.5 py-1 font-mono text-[10px] text-neutral-400 transition hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            >
                              01로
                            </button>
                            <button
                              type="button"
                              disabled={idx === 0 || savingSequence}
                              onClick={() => movePhotoToIndex(idx, idx - 1)}
                              title="앞으로 한 칸"
                              className="rounded p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === sequencePhotos.length - 1 ||
                                savingSequence
                              }
                              onClick={() => movePhotoToIndex(idx, idx + 1)}
                              title="뒤로 한 칸"
                              className="rounded p-1 text-neutral-300 transition hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === sequencePhotos.length - 1 ||
                                savingSequence
                              }
                              onClick={() =>
                                movePhotoToIndex(idx, sequencePhotos.length - 1)
                              }
                              title="맨 뒤로 보내기"
                              className="rounded px-1.5 py-1 font-mono text-[10px] text-neutral-400 transition hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            >
                              끝으로
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={savingSequence}
                            onClick={() => handleRemovePhotoFromSequence(photo)}
                            title="이 연작에서 제외 (사진 원본은 갤러리에 유지됨)"
                            className="rounded p-1 text-neutral-500 transition hover:bg-red-950/60 hover:text-red-300"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {sequenceError && (
                <p className="text-xs text-red-400">{sequenceError}</p>
              )}
            </div>

            {/* 모달 하단 저장 바 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 bg-neutral-950/80 px-5 py-3.5 sm:px-6">
              <p className="text-xs text-neutral-400">
                연작에서 제외한 사진은 삭제되지 않고 메인 갤러리에 그대로 남습니다.
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeSequenceModal}
                  disabled={savingSequence}
                  className="rounded-lg border border-neutral-700 px-4 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveSequence()}
                  disabled={savingSequence}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
                >
                  {savingSequence && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  순서 저장하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2) 연작 기본 정보 & 대표 커버 수정 모달 */}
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

              <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-200">
                    English 버전 (EN · 비워두면 한글 표시)
                  </p>
                  <button
                    type="button"
                    disabled={translatingEdit}
                    onClick={async () => {
                      setTranslatingEdit(true);
                      try {
                        const tr = await translateFieldsToEnglish({
                          title: editForm.title,
                          description: editForm.description,
                        });
                        setEditForm({
                          ...editForm,
                          title_en: tr.title || editForm.title_en,
                          description_en:
                            tr.description || editForm.description_en,
                        });
                      } catch (err) {
                        setEditError(
                          err instanceof Error
                            ? err.message
                            : '자동 번역 실패'
                        );
                      } finally {
                        setTranslatingEdit(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-800/70 bg-sky-950/40 px-2.5 py-1 text-[11px] text-sky-200 transition hover:bg-sky-950/80 disabled:opacity-50"
                  >
                    {translatingEdit ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    영문 자동 채우기
                  </button>
                </div>
                <div>
                  <label className={labelClass}>Series Title (EN)</label>
                  <input
                    type="text"
                    value={editForm.title_en}
                    onChange={(e) =>
                      setEditForm({ ...editForm, title_en: e.target.value })
                    }
                    placeholder="예: Winter Sea of Busan"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Description (EN)</label>
                  <textarea
                    rows={2}
                    value={editForm.description_en}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        description_en: e.target.value,
                      })
                    }
                    placeholder="English series introduction..."
                    className={inputClass}
                  />
                </div>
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
                      선택하지 않으면 이 연작의 01번 사진이 자동으로 커버가 됩니다.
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
                      자동 (01번 사진)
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
                    이 연작에 등록된 사진이 없습니다.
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