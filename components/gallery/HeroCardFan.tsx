'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Dices,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '@/components/layout/LanguageProvider';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import {
  getHeroCroppedImageStyle,
  getUnifiedHeroCardDimensions,
} from '@/lib/heroCrop';
import { pickText } from '@/lib/i18n';
import type { HeroCardRatio, PhotoWithSeries } from '@/types/photo';

interface HeroCardFanProps {
  photos: PhotoWithSeries[];
  totalCount: number;
  cardRatio: HeroCardRatio;
  onSelectPhoto: (photoId: string) => void;
  onScrollToGallery: () => void;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function shufflePhotos(items: PhotoWithSeries[]): PhotoWithSeries[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

export default function HeroCardFan({
  photos,
  totalCount,
  cardRatio,
  onSelectPhoto,
  onScrollToGallery,
}: HeroCardFanProps) {
  const { lang } = useLanguage();

  const featuredDeck = useMemo(() => {
    const selected = photos
      .filter((p) => p.is_featured)
      .sort((a, b) => (a.hero_order ?? 0) - (b.hero_order ?? 0));

    if (selected.length > 0) {
      return selected;
    }
    return photos.slice(0, 7);
  }, [photos]);

  const [luckyDeck, setLuckyDeck] = useState(
    null as PhotoWithSeries[] | null
  );
  const [roulettePhase, setRoulettePhase] = useState(
    'idle' as 'idle' | 'spinning' | 'revealing'
  );
  const [luckyWinnerSlot, setLuckyWinnerSlot] = useState(
    null as number | null
  );

  const deckPhotos = luckyDeck ?? featuredDeck;
  const isRouletteActive = roulettePhase !== 'idle';

  const [mounted, setMounted] = useState(false);
  const [viewport, setViewport] = useState(
    'desktop' as 'mobile' | 'tablet' | 'desktop'
  );
  const [wheelIndex, setWheelIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [poppedSlot, setPoppedSlot] = useState(null as number | null);
  const [edgeSpinDir, setEdgeSpinDir] = useState(0 as -1 | 0 | 1);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const hasDealtRef = useRef(false);
  const stageRef = useRef(null as HTMLDivElement | null);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    moved: false,
  });
  const suppressClickRef = useRef(false);
  const spinTimerRef = useRef(null as number | null);
  const revealTimerRef = useRef(null as number | null);
  const lastLuckyIdRef = useRef(null as string | null);

  const clearRouletteTimers = useCallback(() => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    function handleResize() {
      if (window.innerWidth < 640) {
        setViewport('mobile');
      } else if (window.innerWidth < 1024) {
        setViewport('tablet');
      } else {
        setViewport('desktop');
      }
    }

    handleResize();
    setMounted(true);

    const dealTimer = window.setTimeout(() => {
      hasDealtRef.current = true;
    }, 150);

    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(dealTimer);
      clearRouletteTimers();
      window.removeEventListener('resize', handleResize);
    };
  }, [clearRouletteTimers]);

  // 전체 사진 목록이 변경된 경우(필터/재로드 등) 랜덤 덱 안전 초기화
  useEffect(() => {
    setLuckyDeck(null);
    setLuckyWinnerSlot(null);
  }, [photos]);

  useEffect(() => {
    if (isRouletteActive || edgeSpinDir === 0 || deckPhotos.length < 3) return;

    const firstTick = window.setTimeout(() => {
      setWheelIndex((prev) => prev + edgeSpinDir);
    }, 140);

    const interval = window.setInterval(() => {
      setWheelIndex((prev) => prev + edgeSpinDir);
    }, 430);

    return () => {
      window.clearTimeout(firstTick);
      window.clearInterval(interval);
    };
  }, [edgeSpinDir, deckPhotos.length, isRouletteActive]);

  const count = deckPhotos.length;
  if (count === 0) return null;

  const unifiedDims = getUnifiedHeroCardDimensions(cardRatio, viewport);

  const maxHalfSpan = viewport === 'mobile' ? 2 : 3;
  const halfSpan =
    count >= 3 ? Math.min(maxHalfSpan, Math.floor((count - 1) / 2)) : 0;

  const radius =
    viewport === 'mobile' ? 320 : viewport === 'tablet' ? 490 : 640;
  const stepDeg =
    viewport === 'mobile' ? 12.5 : viewport === 'tablet' ? 11.2 : 10.5;
  const dragUnitPx = viewport === 'mobile' ? 68 : 96;

  const effectiveCenter = wheelIndex - dragOffset;

  const slots: number[] = [];
  if (count === 1) {
    slots.push(0);
  } else if (count === 2) {
    slots.push(0, 1);
  } else {
    const centerFloor = Math.round(effectiveCenter);
    const renderSpan = halfSpan + 1;
    for (let s = centerFloor - renderSpan; s <= centerFloor + renderSpan; s++) {
      slots.push(s);
    }
  }

  const activeDeckIdx = ((Math.round(effectiveCenter) % count) + count) % count;
  const activeCenterPhoto = deckPhotos[activeDeckIdx];
  const poppedPhoto =
    poppedSlot !== null
      ? deckPhotos[((poppedSlot % count) + count) % count]
      : null;
  const spotlightPhoto = poppedPhoto ?? activeCenterPhoto;

  function handleFeelingLucky() {
    if (!mounted || isRouletteActive || photos.length === 0) return;

    clearRouletteTimers();
    setEdgeSpinDir(0);
    setDragOffset(0);
    setLuckyWinnerSlot(null);

    if (photos.length === 1) {
      const onlyPhoto = photos[0];
      setRoulettePhase('revealing');
      setPoppedSlot(0);
      setLuckyWinnerSlot(0);
      revealTimerRef.current = window.setTimeout(() => {
        setRoulettePhase('idle');
        onSelectPhoto(onlyPhoto.id);
      }, 550);
      return;
    }

    const startSlot = Math.round(wheelIndex);
    setWheelIndex(startSlot);

    const currentPhoto = spotlightPhoto ?? activeCenterPhoto;

    // 직전 당첨 사진 및 현재 중앙 카드를 제외하고 전체 아카이브에서 랜덤 당첨작 추첨
    const freshCandidates = photos.filter(
      (p) => p.id !== currentPhoto?.id && p.id !== lastLuckyIdRef.current
    );
    const fallbackCandidates =
      freshCandidates.length > 0
        ? freshCandidates
        : photos.filter((p) => p.id !== currentPhoto?.id);
    const candidatePool =
      fallbackCandidates.length > 0 ? fallbackCandidates : photos;

    const winner =
      candidatePool[Math.floor(Math.random() * candidatePool.length)];
    lastLuckyIdRef.current = winner.id;

    const deckSize = Math.min(
      photos.length,
      Math.max(featuredDeck.length, 9)
    );

    let totalSteps =
      deckSize === 2 ? 9 : 15 + Math.floor(Math.random() * 5);
    if (totalSteps % deckSize === 0) {
      totalSteps += 1;
    }

    const targetSlot = startSlot + totalSteps;
    const startDeckIdx = ((startSlot % deckSize) + deckSize) % deckSize;
    const winnerDeckIdx = ((targetSlot % deckSize) + deckSize) % deckSize;

    // 시작 슬롯에는 현재 중앙 카드를, 도착 슬롯에는 당첨 카드를 배치해 끊김 없이 회전 시작
    const nextDeck = new Array(deckSize) as PhotoWithSeries[];
    nextDeck[winnerDeckIdx] = winner;
    if (currentPhoto && currentPhoto.id !== winner.id) {
      nextDeck[startDeckIdx] = currentPhoto;
    }

    const fillers = shufflePhotos(
      photos.filter(
        (p) => p.id !== winner.id && p.id !== currentPhoto?.id
      )
    );
    let fillerCursor = 0;
    for (let i = 0; i < deckSize; i++) {
      if (!nextDeck[i]) {
        nextDeck[i] = fillers[fillerCursor % fillers.length] ?? winner;
        fillerCursor += 1;
      }
    }

    // 회전 중 덱 썸네일 및 당첨작 고해상도 이미지 백그라운드 선로딩
    if (typeof window !== 'undefined') {
      nextDeck.forEach((p) => {
        const thumb = new window.Image();
        thumb.src = getOptimizedImageUrl(p.image_url, 900);
      });
      const fullRes = new window.Image();
      fullRes.src = getOptimizedImageUrl(winner.image_url, 2200);
    }

    setLuckyDeck(nextDeck);
    setPoppedSlot(null);
    setRoulettePhase('spinning');

    let step = 0;
    const tick = () => {
      step += 1;
      const nextSlot = startSlot + step;
      setWheelIndex(nextSlot);

      if (step < totalSteps) {
        const progress = step / totalSteps;
        const nextDelay = Math.round(48 + Math.pow(progress, 2.8) * 310);
        spinTimerRef.current = window.setTimeout(tick, nextDelay);
      } else {
        const landedSlot = deckSize === 2 ? winnerDeckIdx : targetSlot;
        setRoulettePhase('revealing');
        setPoppedSlot(landedSlot);
        setLuckyWinnerSlot(landedSlot);

        revealTimerRef.current = window.setTimeout(() => {
          setRoulettePhase('idle');
          onSelectPhoto(winner.id);
        }, 580);
      }
    };

    spinTimerRef.current = window.setTimeout(tick, 55);
  }

  function handleResetToFeatured() {
    if (isRouletteActive) return;
    clearRouletteTimers();
    setLuckyDeck(null);
    setWheelIndex(0);
    setDragOffset(0);
    setPoppedSlot(null);
    setLuckyWinnerSlot(null);
  }

  function handleStagePointerDown(e: React.PointerEvent) {
    if (!mounted || isRouletteActive || count < 2) return;
    if (e.pointerType === 'touch') {
      setIsTouchDevice(true);
    }
    setLuckyWinnerSlot(null);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      moved: false,
    };
  }

  function handleStagePointerMove(e: React.PointerEvent) {
    if (!mounted || isRouletteActive) return;
    const drag = dragStateRef.current;

    if (drag.active && count >= 2) {
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 10) {
        drag.moved = true;
        setEdgeSpinDir(0);
        setPoppedSlot(null);
        setDragOffset(dx / dragUnitPx);
        return;
      }
    }

    if (e.pointerType === 'mouse' && !drag.active && count >= 3) {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const normX =
        (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const normY = (e.clientY - rect.top) / rect.height;

      const inVerticalBand = normY >= 0.12 && normY <= 0.92;
      if (inVerticalBand && normX <= -0.74) {
        setEdgeSpinDir(-1);
        setPoppedSlot(null);
      } else if (inVerticalBand && normX >= 0.74) {
        setEdgeSpinDir(1);
        setPoppedSlot(null);
      } else if (edgeSpinDir !== 0) {
        setEdgeSpinDir(0);
      }
    }
  }

  function finishDrag() {
    const drag = dragStateRef.current;
    if (!drag.active) return;

    if (drag.moved) {
      const deltaSteps = Math.round(-dragOffset);
      if (deltaSteps !== 0) {
        setWheelIndex((prev) => prev + deltaSteps);
      } else if (Math.abs(dragOffset) > 0.22) {
        setWheelIndex((prev) => prev + (dragOffset < 0 ? 1 : -1));
      }
      setDragOffset(0);
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 90);
    }

    dragStateRef.current = { active: false, startX: 0, moved: false };
  }

  function handleCardClick(slot: number, photoId: string) {
    if (suppressClickRef.current || isRouletteActive) return;

    if (isTouchDevice && poppedSlot !== slot) {
      setLuckyWinnerSlot(null);
      setPoppedSlot(slot);
      return;
    }

    onSelectPhoto(photoId);
  }

  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-between overflow-hidden border-b border-line px-4 py-8 sm:px-6 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(circle at 50% 54%, color-mix(in oklab, var(--ink) 7%, transparent) 0%, transparent 66%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-2xl text-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.24em] text-ink-subtle uppercase">
            <Sparkles className="h-3 w-3" />
            {luckyDeck
              ? `Lucky Shuffle · ${count} of ${totalCount} Frames`
              : `Selected Works · ${count} Cards in Deck`}
          </p>

          {luckyDeck && !isRouletteActive && (
            <button
              type="button"
              onClick={handleResetToFeatured}
              title={
                lang === 'en'
                  ? 'Return to Selected Works deck'
                  : '원래 대표 사진 덱으로 돌아가기'
              }
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface/80 px-2 py-0.5 font-mono text-[10px] text-ink-muted transition hover:border-line-strong hover:text-ink"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>{lang === 'en' ? 'Selected' : '대표 덱'}</span>
            </button>
          )}
        </div>

        <h1 className="mt-2.5 font-serif text-3xl font-medium tracking-tight text-ink italic sm:text-5xl">
          Draw a Frame from the Archive
        </h1>
        <p className="mt-2 text-xs text-ink-muted sm:text-sm">
          {lang === 'en'
            ? 'Select a card to jump to the gallery and view the full image · hover near either edge or swipe to browse more photos'
            : '카드를 골라 클릭하면 아래 갤러리로 이동해 원본 구도로 확대됩니다 · 양끝에 마우스를 두거나 스와이프해 다른 사진을 돌려보세요'}
        </p>
      </div>

      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={() => {
          if (isRouletteActive) return;
          finishDrag();
          setEdgeSpinDir(0);
          setPoppedSlot(null);
        }}
        className="relative mx-auto flex h-[340px] w-full max-w-5xl touch-pan-y items-center justify-center select-none sm:h-[420px]"
      >
        {mounted ? (
          <>
            {count >= 3 && (
              <>
                <button
                  type="button"
                  disabled={isRouletteActive}
                  aria-label={
                    lang === 'en'
                      ? 'Previous featured photo'
                      : '이전 대표 사진 돌리기'
                  }
                  onClick={() => {
                    setLuckyWinnerSlot(null);
                    setPoppedSlot(null);
                    setWheelIndex((prev) => prev - 1);
                  }}
                  className={`absolute left-1 z-40 flex h-11 w-11 items-center justify-center rounded-full border transition disabled:opacity-40 sm:left-3 ${
                    edgeSpinDir === -1
                      ? 'scale-105 border-ink bg-ink text-canvas shadow-lg'
                      : 'border-line bg-surface/80 text-ink-muted backdrop-blur-sm hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={isRouletteActive}
                  aria-label={
                    lang === 'en'
                      ? 'Next featured photo'
                      : '다음 대표 사진 돌리기'
                  }
                  onClick={() => {
                    setLuckyWinnerSlot(null);
                    setPoppedSlot(null);
                    setWheelIndex((prev) => prev + 1);
                  }}
                  className={`absolute right-1 z-40 flex h-11 w-11 items-center justify-center rounded-full border transition disabled:opacity-40 sm:right-3 ${
                    edgeSpinDir === 1
                      ? 'scale-105 border-ink bg-ink text-canvas shadow-lg'
                      : 'border-line bg-surface/80 text-ink-muted backdrop-blur-sm hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {slots.map((slot) => {
              const deckIdx = ((slot % count) + count) % count;
              const photo = deckPhotos[deckIdx];

              let rel = slot - effectiveCenter;
              if (count === 2) {
                const parity = ((Math.round(effectiveCenter) % 2) + 2) % 2;
                const ordered = parity === 0 ? slot : 1 - slot;
                rel = ordered === 0 ? -0.58 : 0.58;
              }

              const absRel = Math.abs(rel);
              const isVisible = count <= 2 || absRel <= halfSpan + 0.35;
              const isPopped = poppedSlot === slot && edgeSpinDir === 0;
              const isLuckyWinner = luckyWinnerSlot === slot && isPopped;

              const angleDeg = rel * stepDeg;
              const angleRad = (angleDeg * Math.PI) / 180;

              const baseX = Math.sin(angleRad) * radius;
              const baseY =
                (1 - Math.cos(angleRad)) * radius +
                (absRel > halfSpan ? (absRel - halfSpan) * 58 : 0);

              const neighborSpread =
                poppedSlot !== null && poppedSlot !== slot
                  ? slot < poppedSlot
                    ? -16
                    : 16
                  : 0;

              const lift = viewport === 'mobile' ? 34 : 50;
              const popX = isPopped ? Math.sin(angleRad) * lift : 0;
              const popY = isPopped ? -Math.cos(angleRad) * lift - 10 : 0;

              const targetX = round2(baseX + neighborSpread + popX);
              const targetY = round2(baseY + popY);
              const targetRotate = round2(
                isPopped ? angleDeg * 0.6 : angleDeg
              );
              const targetScale = isLuckyWinner
                ? 1.11
                : isPopped
                  ? 1.08
                  : isVisible
                    ? 1
                    : 0.84;
              const targetOpacity = isVisible
                ? 1
                : round2(Math.max(0, 1 - (absRel - halfSpan) * 1.45));

              const zIndex = isPopped
                ? 80
                : Math.max(1, 40 - Math.round(absRel * 8));

              const cardMeta = [
                photo.focal_length !== null ? `${photo.focal_length}mm` : null,
                photo.aperture !== null ? `f/${photo.aperture}` : null,
              ]
                .filter(Boolean)
                .join(' ');

              const springStiffness = dragStateRef.current.moved
                ? 420
                : roulettePhase === 'spinning'
                  ? 340
                  : 230;
              const springDamping = dragStateRef.current.moved
                ? 34
                : roulettePhase === 'spinning'
                  ? 30
                  : 25;

              return (
                <motion.button
                  key={count <= 2 ? `pair-${slot}` : `slot-${slot}`}
                  type="button"
                  onPointerEnter={(e) => {
                    if (
                      !isRouletteActive &&
                      e.pointerType === 'mouse' &&
                      isVisible &&
                      edgeSpinDir === 0
                    ) {
                      setLuckyWinnerSlot(null);
                      setPoppedSlot(slot);
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (
                      !isRouletteActive &&
                      e.pointerType === 'mouse' &&
                      poppedSlot === slot
                    ) {
                      setPoppedSlot(null);
                    }
                  }}
                  onClick={() => handleCardClick(slot, photo.id)}
                  initial={
                    hasDealtRef.current
                      ? false
                      : {
                          opacity: 0,
                          x: 0,
                          y: 28,
                          rotate: 0,
                          scale: 0.94,
                        }
                  }
                  animate={{
                    x: targetX,
                    y: targetY,
                    rotate: targetRotate,
                    scale: targetScale,
                    opacity: targetOpacity,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: springStiffness,
                    damping: springDamping,
                    mass: roulettePhase === 'spinning' ? 0.75 : 0.85,
                  }}
                  style={{
                    zIndex,
                    pointerEvents: isVisible ? 'auto' : 'none',
                    boxShadow: 'var(--card-shadow)',
                  }}
                  className={`group absolute flex flex-col rounded-[4px] border bg-card-mat p-2 pb-2.5 text-left transition-colors ${
                    isLuckyWinner
                      ? 'border-ink ring-2 ring-ink/50'
                      : isPopped
                        ? 'border-ink ring-1 ring-ink/30'
                        : 'border-line hover:border-line-strong'
                  }`}
                >
                  <div
                    data-photo-guard
                    style={{ width: unifiedDims.w, height: unifiedDims.h }}
                    className="photo-guard relative overflow-hidden rounded-[2px] bg-surface-muted"
                  >
                    <img
                      src={getOptimizedImageUrl(photo.image_url, 900)}
                      alt={
                        pickText(lang, photo.title, photo.title_en) ||
                        `대표 사진 #${deckIdx + 1}`
                      }
                      draggable={false}
                      style={getHeroCroppedImageStyle({
                        photoWidth: photo.width,
                        photoHeight: photo.height,
                        ratio: cardRatio,
                        cropX: photo.hero_crop_x ?? 50,
                        cropY: photo.hero_crop_y ?? 50,
                        zoom: photo.hero_crop_zoom ?? 1,
                      })}
                    />

                    {isPopped && (
                      <span className="pointer-events-none absolute right-2 bottom-2 z-20 rounded-full bg-ink/90 px-2.5 py-1 text-[10px] font-medium text-canvas backdrop-blur-sm">
                        {isLuckyWinner
                          ? lang === 'en'
                            ? '✦ Lucky Pick!'
                            : '✦ 오늘의 랜덤 픽!'
                          : lang === 'en'
                            ? isTouchDevice
                              ? 'Tap again to view ↘'
                              : 'Open in gallery ↘'
                            : isTouchDevice
                              ? '한 번 더 탭하여 감상 ↘'
                              : '갤러리에서 열기 ↘'}
                      </span>
                    )}
                  </div>

                  <div
                    style={{ width: unifiedDims.w }}
                    className="mt-2 flex items-center justify-between gap-2 px-0.5 font-mono text-[10px] text-ink-subtle"
                  >
                    <span>NO.{String(deckIdx + 1).padStart(2, '0')}</span>
                    <span className="truncate">
                      {cardMeta || photo.camera_model || 'ARCHIVE'}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </>
        ) : (
          <div
            aria-hidden="true"
            className="h-56 w-44 rounded-[4px] border border-line/60 bg-card-mat/40"
          />
        )}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center gap-3 text-center">
        <div className="min-h-[38px]">
          {spotlightPhoto && (
            <>
              <p className="text-sm font-medium text-ink">
                {pickText(
                  lang,
                  spotlightPhoto.title,
                  spotlightPhoto.title_en
                ) || 'Untitled Frame'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                {[
                  spotlightPhoto.camera_model,
                  spotlightPhoto.lens_model,
                  spotlightPhoto.focal_length !== null
                    ? `${spotlightPhoto.focal_length}mm`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Original Aspect Ratio Print'}
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={isRouletteActive || photos.length === 0}
            onClick={handleFeelingLucky}
            aria-label={
              lang === 'en'
                ? 'Spin the archive roulette to draw a random photograph'
                : '아카이브 룰렛을 돌려 랜덤 사진 한 장 뽑기'
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-ink px-4 py-1.5 text-xs font-medium text-canvas shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:cursor-wait disabled:opacity-80"
          >
            <Dices
              className={`h-3.5 w-3.5 shrink-0 ${
                roulettePhase === 'spinning' ? 'animate-spin' : ''
              }`}
            />
            <span>
              {roulettePhase === 'spinning'
                ? lang === 'en'
                  ? 'Spinning...'
                  : '룰렛 회전 중...'
                : roulettePhase === 'revealing'
                  ? lang === 'en'
                    ? 'Lucky Pick!'
                    : '당첨! 여는 중...'
                  : "I'm Feeling Lucky!"}
            </span>
          </button>

          <button
            type="button"
            disabled={isRouletteActive}
            onClick={onScrollToGallery}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-4 py-1.5 text-xs text-ink-muted backdrop-blur-sm transition hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <span>
              {lang === 'en'
                ? `Explore Full Archive (${totalCount})`
                : `아래 전체 아카이브 둘러보기 (${totalCount}장)`}
            </span>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}