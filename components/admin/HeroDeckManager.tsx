'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Move,
  Plus,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import {
  getHeroCropMetrics,
  getHeroCroppedImageStyle,
  HERO_RATIO_OPTIONS,
  normalizeHeroRatio,
} from '@/lib/heroCrop';
import { supabase } from '@/lib/supabase';
import type { HeroCardRatio, Photo } from '@/types/photo';

function getPreviewDimensions(ratio: HeroCardRatio): { w: number; h: number } {
  if (ratio === '4:5') return { w: 256, h: 320 };
  if (ratio === '1:1') return { w: 276, h: 276 };
  if (ratio === '4:3') return { w: 296, h: 222 };
  return { w: 246, h: 328 };
}

function getMiniDimensions(ratio: HeroCardRatio): { w: number; h: number } {
  if (ratio === '4:5') return { w: 96, h: 120 };
  if (ratio === '1:1') return { w: 104, h: 104 };
  if (ratio === '4:3') return { w: 120, h: 90 };
  return { w: 93, h: 124 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export default function HeroDeckManager() {
  const [photos, setPhotos] = useState([] as Photo[]);
  const [cardRatio, setCardRatio] = useState('3:4' as HeroCardRatio);
  const [loading, setLoading] = useState(true);
  const [savingRatio, setSavingRatio] = useState(false);
  const [savingCrop, setSavingCrop] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null as string | null);
  const [errorMessage, setErrorMessage] = useState(null as string | null);

  // 현재 크롭 스튜디오에서 편집 중인 사진 및 좌표 상태
  const [activePhotoId, setActivePhotoId] = useState(null as string | null);
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const [cropZoom, setCropZoom] = useState(1);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);

  const dragRef = useRef({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startCropX: 50,
    startCropY: 50,
    boxW: 246,
    boxH: 328,
  });

  useEffect(() => {
    let ignore = false;

    async function loadInitial() {
      setLoading(true);
      setErrorMessage(null);

      const [photosResult, profileResult] = await Promise.all([
        supabase
          .from('photos')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('site_profile')
          .select('hero_card_ratio')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      if (ignore) return;

      if (photosResult.error) {
        setErrorMessage(
          `사진 목록을 불러오지 못했습니다: ${photosResult.error.message}`
        );
      } else {
        const list = (photosResult.data ?? []) as Photo[];
        setPhotos(list);

        const featured = list
          .filter((p) => p.is_featured)
          .sort((a, b) => (a.hero_order ?? 0) - (b.hero_order ?? 0));
        const firstTarget = featured[0] ?? list[0] ?? null;
        if (firstTarget) {
          setActivePhotoId(firstTarget.id);
          setCropX(firstTarget.hero_crop_x ?? 50);
          setCropY(firstTarget.hero_crop_y ?? 50);
          setCropZoom(firstTarget.hero_crop_zoom ?? 1);
        }
      }

      if (profileResult.data) {
        setCardRatio(normalizeHeroRatio(profileResult.data.hero_card_ratio));
      }

      setLoading(false);
    }

    void loadInitial();
    return () => {
      ignore = true;
    };
  }, []);

  const selectedDeck = useMemo(() => {
    return photos
      .filter((p) => p.is_featured)
      .sort((a, b) => (a.hero_order ?? 0) - (b.hero_order ?? 0));
  }, [photos]);

  const activePhoto = useMemo(() => {
    if (!activePhotoId) return null;
    return photos.find((p) => p.id === activePhotoId) ?? null;
  }, [photos, activePhotoId]);

  function selectPhotoForStudio(photo: Photo) {
    setActivePhotoId(photo.id);
    setCropX(photo.hero_crop_x ?? 50);
    setCropY(photo.hero_crop_y ?? 50);
    setCropZoom(photo.hero_crop_zoom ?? 1);
    setStatusMessage(null);
  }

  async function handleChangeRatio(nextRatio: HeroCardRatio) {
    setCardRatio(nextRatio);
    setSavingRatio(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const { error } = await supabase.from('site_profile').upsert(
      {
        id: 1,
        hero_card_ratio: nextRatio,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    setSavingRatio(false);

    if (error) {
      setErrorMessage(`카드 비율 저장 실패: ${error.message}`);
      return;
    }

    setStatusMessage(
      `히어로 카드덱 비율이 ${nextRatio}로 통일되어 저장되었습니다.`
    );
  }

  async function handleAddToDeck(photo: Photo) {
    setErrorMessage(null);
    setStatusMessage(null);

    const nextOrder =
      selectedDeck.length > 0
        ? Math.max(...selectedDeck.map((p) => p.hero_order ?? 0)) + 1
        : 0;

    const { data, error } = await supabase
      .from('photos')
      .update({
        is_featured: true,
        hero_order: nextOrder,
      })
      .eq('id', photo.id)
      .select()
      .single();

    if (error || !data) {
      setErrorMessage(`덱 추가 실패: ${error?.message ?? '알 수 없는 오류'}`);
      return;
    }

    const updated = data as Photo;
    setPhotos((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    selectPhotoForStudio(updated);
    setStatusMessage('히어로 카드덱에 추가되었습니다. 오른쪽에서 구도를 맞춰보세요.');
  }

  async function handleRemoveFromDeck(photoId: string) {
    setErrorMessage(null);
    setStatusMessage(null);

    const { data, error } = await supabase
      .from('photos')
      .update({ is_featured: false })
      .eq('id', photoId)
      .select()
      .single();

    if (error || !data) {
      setErrorMessage(`덱 제외 실패: ${error?.message ?? '알 수 없는 오류'}`);
      return;
    }

    const updated = data as Photo;
    setPhotos((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setStatusMessage('히어로 카드덱에서 제외했습니다.');
  }

  async function handleMoveOrder(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selectedDeck.length) return;

    const reordered = [...selectedDeck];
    const temp = reordered[index];
    reordered[index] = reordered[targetIdx];
    reordered[targetIdx] = temp;

    const orderMap = new Map<string, number>();
    reordered.forEach((item, idx) => {
      orderMap.set(item.id, idx);
    });

    setPhotos((prev) =>
      prev.map((item) =>
        orderMap.has(item.id)
          ? { ...item, hero_order: orderMap.get(item.id) }
          : item
      )
    );

    await Promise.all(
      reordered.map((item, idx) =>
        supabase.from('photos').update({ hero_order: idx }).eq('id', item.id)
      )
    );
  }

  async function handleSaveCrop() {
    if (!activePhoto) return;

    setSavingCrop(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const nextOrder = activePhoto.is_featured
      ? (activePhoto.hero_order ?? 0)
      : selectedDeck.length > 0
      ? Math.max(...selectedDeck.map((p) => p.hero_order ?? 0)) + 1
      : 0;

    const payload = {
      is_featured: true,
      hero_order: nextOrder,
      hero_crop_x: Number(cropX.toFixed(2)),
      hero_crop_y: Number(cropY.toFixed(2)),
      hero_crop_zoom: Number(cropZoom.toFixed(2)),
    };

    const { data, error } = await supabase
      .from('photos')
      .update(payload)
      .eq('id', activePhoto.id)
      .select()
      .single();

    setSavingCrop(false);

    if (error || !data) {
      setErrorMessage(`크롭 저장 실패: ${error?.message ?? '알 수 없는 오류'}`);
      return;
    }

    const updated = data as Photo;
    setPhotos((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setStatusMessage('카드 크롭 구도가 저장되어 메인 히어로에 반영되었습니다.');
  }

  function handleCropPointerDown(e: React.PointerEvent) {
    if (!activePhoto) return;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const rect = target.getBoundingClientRect();

    dragRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCropX: cropX,
      startCropY: cropY,
      boxW: rect.width,
      boxH: rect.height,
    };
    setIsDraggingCrop(true);
  }

  function handleCropPointerMove(e: React.PointerEvent) {
    if (!dragRef.current.active || !activePhoto) return;

    const { startClientX, startClientY, startCropX, startCropY, boxW, boxH } =
      dragRef.current;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;

    const { wRatio, hRatio } = getHeroCropMetrics(
      activePhoto.width,
      activePhoto.height,
      cardRatio,
      cropZoom
    );

    const overflowX = (wRatio - 1) * boxW;
    const overflowY = (hRatio - 1) * boxH;

    if (overflowX > 0.5) {
      setCropX(clamp(startCropX - (dx / overflowX) * 100, 0, 100));
    }
    if (overflowY > 0.5) {
      setCropY(clamp(startCropY - (dy / overflowY) * 100, 0, 100));
    }
  }

  function handleCropPointerUp() {
    dragRef.current.active = false;
    setIsDraggingCrop(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-neutral-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (photos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-800 py-20 text-center text-sm text-neutral-400">
        먼저 사진을 1장 이상 업로드하면 히어로 카드덱을 구성할 수 있습니다.
      </div>
    );
  }

  const previewDims = getPreviewDimensions(cardRatio);
  const miniDims = getMiniDimensions(cardRatio);

  return (
    <div className="space-y-6">
      {/* 1) 상단 통일 카드 비율 선택 바 */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-neutral-300" />
              히어로 부채꼴 카드 크기 통일 비율
            </h2>
            <p className="mt-0.5 text-xs text-neutral-400">
              메인 첫 화면의 모든 카드를 동일한 프레임 크기로 통일합니다. (선택된 카드{' '}
              <strong className="text-white">{selectedDeck.length}</strong>장 · 5~12장 권장)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {HERO_RATIO_OPTIONS.map((opt) => {
              const active = cardRatio === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingRatio}
                  onClick={() => void handleChangeRatio(opt.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-white text-neutral-950'
                      : 'border border-neutral-800 bg-neutral-950 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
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

      {/* 2) 메인 작업 공간: 왼쪽 선택된 카드덱 & 보관함 / 오른쪽 드래그 크롭 스튜디오 */}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* 현재 히어로 카드덱 (순서 조정 & 미리보기) */}
          <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-white">
                  현재 히어로 카드덱 ({selectedDeck.length}장)
                </h3>
                <p className="text-xs text-neutral-400">
                  카드를 클릭하면 오른쪽에서 크롭 위치를 조정할 수 있고, 화살표로 순서를 바꿀 수 있습니다.
                </p>
              </div>
            </div>

            {selectedDeck.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-800 py-10 text-center text-xs text-neutral-500">
                아직 선정된 히어로 카드가 없습니다. 아래 전체 사진에서 카드를 추가해 보세요.
              </div>
            ) : (
              <div className="flex flex-wrap gap-3.5">
                {selectedDeck.map((photo, idx) => {
                  const isFocused = activePhotoId === photo.id;
                  const liveX = isFocused ? cropX : (photo.hero_crop_x ?? 50);
                  const liveY = isFocused ? cropY : (photo.hero_crop_y ?? 50);
                  const liveZoom = isFocused
                    ? cropZoom
                    : (photo.hero_crop_zoom ?? 1);

                  return (
                    <div
                      key={photo.id}
                      onClick={() => selectPhotoForStudio(photo)}
                      className={`group cursor-pointer rounded-lg border bg-neutral-950 p-2 transition ${
                        isFocused
                          ? 'border-white ring-1 ring-white/40'
                          : 'border-neutral-800 hover:border-neutral-600'
                      }`}
                    >
                      <div
                        style={{ width: miniDims.w, height: miniDims.h }}
                        className="relative overflow-hidden rounded-[2px] bg-neutral-900"
                      >
                        <img
                          src={getOptimizedImageUrl(photo.image_url, 500)}
                          alt={photo.title ?? `Hero #${idx + 1}`}
                          draggable={false}
                          style={getHeroCroppedImageStyle({
                            photoWidth: photo.width,
                            photoHeight: photo.height,
                            ratio: cardRatio,
                            cropX: liveX,
                            cropY: liveY,
                            zoom: liveZoom,
                          })}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] text-neutral-400">
                          NO.{String(idx + 1).padStart(2, '0')}
                        </span>
                        <div
                          className="flex items-center gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveOrder(idx, -1)}
                            className="rounded p-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            title="앞으로 이동"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedDeck.length - 1}
                            onClick={() => void handleMoveOrder(idx, 1)}
                            className="rounded p-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-25"
                            title="뒤로 이동"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveFromDeck(photo.id)}
                            className="rounded p-0.5 text-neutral-400 hover:bg-red-950 hover:text-red-300"
                            title="덱에서 제외"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 전체 사진 보관함에서 히어로 카드 고르기 */}
          <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4 sm:p-5">
            <h3 className="mb-1 text-sm font-medium text-white">
              전체 사진에서 선정하기 ({photos.length}장)
            </h3>
            <p className="mb-4 text-xs text-neutral-400">
              원하는 사진을 클릭해 미리보거나 <strong>+ 덱에 추가</strong>로 히어로 부채꼴에 올리세요.
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {photos.map((photo) => {
                const inDeck = photo.is_featured;
                const isFocused = activePhotoId === photo.id;

                return (
                  <div
                    key={photo.id}
                    onClick={() => selectPhotoForStudio(photo)}
                    className={`cursor-pointer overflow-hidden rounded-xl border bg-neutral-950 transition ${
                      isFocused
                        ? 'border-white'
                        : inDeck
                        ? 'border-emerald-700/70'
                        : 'border-neutral-800 hover:border-neutral-600'
                    }`}
                  >
                    <div className="relative flex h-28 items-center justify-center bg-neutral-900 p-1.5">
                      <img
                        src={getOptimizedImageUrl(photo.image_url, 400)}
                        alt={photo.title ?? '보관함 사진'}
                        loading="lazy"
                        className="max-h-full w-auto max-w-full rounded object-contain"
                      />
                      {inDeck && (
                        <span className="absolute top-1.5 left-1.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-semibold text-neutral-950">
                          선택됨
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center justify-between gap-1.5 p-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="truncate text-[11px] text-neutral-300">
                        {photo.title || '(제목 없음)'}
                      </span>

                      {inDeck ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveFromDeck(photo.id)}
                          className="shrink-0 rounded-md border border-neutral-700 px-2 py-1 text-[10px] text-neutral-300 hover:bg-neutral-800"
                        >
                          제외
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleAddToDeck(photo)}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-neutral-950 hover:bg-neutral-200"
                        >
                          <Plus className="h-3 w-3" />
                          덱 추가
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* 오른쪽: 인터랙티브 카드 크롭 조정 스튜디오 */}
        <aside className="sticky top-24 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">
              카드 크롭 & 구도 스튜디오
            </h3>
            <p className="mt-0.5 text-xs text-neutral-400">
              아래 카드 안의 사진을 직접 드래그해 구도를 맞추세요.
            </p>
          </div>

          {activePhoto ? (
            <div className="space-y-4">
              {/* 실제 히어로 카드와 동일한 매트 프레임 미리보기 */}
              <div className="flex justify-center rounded-xl bg-neutral-950 py-5">
                <div className="rounded-[4px] border border-neutral-700 bg-neutral-900 p-2.5 pb-3 shadow-2xl">
                  <div
                    onPointerDown={handleCropPointerDown}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={handleCropPointerUp}
                    style={{
                      width: previewDims.w,
                      height: previewDims.h,
                    }}
                    className="relative cursor-grab touch-none overflow-hidden rounded-[2px] bg-neutral-950 select-none active:cursor-grabbing"
                  >
                    <img
                      src={getOptimizedImageUrl(activePhoto.image_url, 1000)}
                      alt={activePhoto.title ?? '크롭 미리보기'}
                      draggable={false}
                      style={getHeroCroppedImageStyle({
                        photoWidth: activePhoto.width,
                        photoHeight: activePhoto.height,
                        ratio: cardRatio,
                        cropX,
                        cropY,
                        zoom: cropZoom,
                      })}
                    />

                    {/* 드래그 중 3분할 구도 가이드라인 */}
                    <div
                      className={`pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity ${
                        isDraggingCrop ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      <div className="border-r border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-r border-b border-white/35" />
                      <div className="border-b border-white/35" />
                      <div className="border-r border-white/35" />
                      <div className="border-r border-white/35" />
                      <div />
                    </div>

                    <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-neutral-200 backdrop-blur-sm">
                      <Move className="h-3 w-3" />
                      드래그하여 이동
                    </span>
                  </div>

                  <div
                    style={{ width: previewDims.w }}
                    className="mt-2 flex items-center justify-between px-0.5 font-mono text-[10px] text-neutral-400"
                  >
                    <span>HERO CARD · {cardRatio}</span>
                    <span className="truncate">
                      {activePhoto.focal_length
                        ? `${activePhoto.focal_length}mm`
                        : activePhoto.camera_model || 'ARCHIVE'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 확대(Zoom) 슬라이더 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5" />
                    확대 배율
                  </span>
                  <span className="font-mono text-neutral-200">
                    {cropZoom.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="2.6"
                  step="0.02"
                  value={cropZoom}
                  onChange={(e) => setCropZoom(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCropX(50);
                    setCropY(50);
                    setCropZoom(1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-3 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  중앙 초기화
                </button>

                <button
                  type="button"
                  disabled={savingCrop}
                  onClick={() => void handleSaveCrop()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
                >
                  {savingCrop && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {activePhoto.is_featured
                    ? '크롭 구도 저장'
                    : '덱에 추가 & 크롭 저장'}
                </button>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}