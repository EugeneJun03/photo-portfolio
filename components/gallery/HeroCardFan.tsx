'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudinary';
import type { PhotoWithSeries } from '@/types/photo';

interface HeroCardFanProps {
  photos: PhotoWithSeries[];
  totalCount: number;
  onSelectPhoto: (photoId: string) => void;
  onScrollToGallery: () => void;
}

function getCardImageDimensions(
  width: number,
  height: number,
  viewport: 'mobile' | 'tablet' | 'desktop'
) {
  const maxW = viewport === 'mobile' ? 148 : viewport === 'tablet' ? 192 : 228;
  const maxH = viewport === 'mobile' ? 182 : viewport === 'tablet' ? 232 : 272;
  const safeW = width > 0 ? width : 4;
  const safeH = height > 0 ? height : 5;
  const scale = Math.min(maxW / safeW, maxH / safeH);

  return {
    w: Math.max(88, Math.round(safeW * scale)),
    h: Math.max(88, Math.round(safeH * scale)),
  };
}

export default function HeroCardFan({
  photos,
  totalCount,
  onSelectPhoto,
  onScrollToGallery,
}: HeroCardFanProps) {
  // 대표 사진(is_featured)을 우선 배치하고, 룰렛 풀을 최대 16장까지 구성
  const deckPhotos = useMemo(() => {
    const featured = photos.filter((p) => p.is_featured);
    const others = photos.filter((p) => !p.is_featured);
    return [...featured, ...others].slice(0, 16);
  }, [photos]);

  const [viewport, setViewport] = useState<'mobile' | 'tablet' | 'desktop'>(
    'desktop'
  );
  const [wheelIndex, setWheelIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [poppedSlot, setPoppedSlot] = useState<number | null>(null);
  const [edgeSpinDir, setEdgeSpinDir] = useState<-1 | 0 | 1>(0);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    moved: boolean;
  }>({ active: false, startX: 0, moved: false });
  const suppressClickRef = useRef(false);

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
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 마우스가 부채꼴 양끝에 머물 때 룰렛처럼 연속 회전
  useEffect(() => {
    if (edgeSpinDir === 0 || deckPhotos.length < 3) return;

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
  }, [edgeSpinDir, deckPhotos.length]);

  const count = deckPhotos.length;
  if (count === 0) return null;

  const maxHalfSpan = viewport === 'mobile' ? 2 : 3;
  const halfSpan =
    count >= 3 ? Math.min(maxHalfSpan, Math.floor((count - 1) / 2)) : 0;

  const radius =
    viewport === 'mobile' ? 320 : viewport === 'tablet' ? 490 : 640;
  const stepDeg =
    viewport === 'mobile' ? 12.5 : viewport === 'tablet' ? 11.2 : 10.5;
  const dragUnitPx = viewport === 'mobile' ? 68 : 96;

  const effectiveCenter = wheelIndex - dragOffset;

  // 현재 중앙 기준 앞뒤 슬롯 생성 (양끝 +1 슬롯은 아래에서 룰렛처럼 솟아오르는 대기 슬롯)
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

  function handleStagePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (count < 2) return;
    if (e.pointerType === 'touch') {
      setIsTouchDevice(true);
    }
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      moved: false,
    };
  }

  function handleStagePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;

    // 1) 드래그·스와이프 중일 때 실시간 룰렛 회전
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

    // 2) 마우스가 부채꼴 왼쪽·오른쪽 끝 영역에 가면 자동 룰렛 회전
    if (e.pointerType === 'mouse' && !drag.active && count >= 3) {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const normX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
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
    if (suppressClickRef.current) return;

    // 모바일 터치에서는 첫 탭에 카드가 뽑히듯 튀어나오고, 두 번째 탭에 갤러리로 이동
    if (isTouchDevice && poppedSlot !== slot) {
      setPoppedSlot(slot);
      return;
    }

    onSelectPhoto(photoId);
  }

  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-between overflow-hidden border-b border-line px-4 py-8 sm:px-6 sm:py-10">
      {/* 은은한 배경 스포트라이트 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(circle at 50% 54%, color-mix(in oklab, var(--ink) 7%, transparent) 0%, transparent 66%)',
        }}
      />

      {/* 상단 에디토리얼 타이틀 */}
      <div className="relative z-10 mx-auto max-w-2xl text-center">
        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.24em] text-ink-subtle uppercase">
          <Sparkles className="h-3 w-3" />
          Selected Works · {count} Cards in Deck
        </p>
        <h1 className="mt-2.5 font-serif text-3xl font-medium tracking-tight text-ink italic sm:text-5xl">
          Draw a Frame from the Archive
        </h1>
        <p className="mt-2 text-xs text-ink-muted sm:text-sm">
          카드를 골라 클릭하면 아래 갤러리로 이동해 원본 구도로 확대됩니다 ·
          양끝에 마우스를 두거나 스와이프해 다른 사진을 돌려보세요
        </p>
      </div>

      {/* 중앙 부채형 카드 패 & 룰렛 스테이지 */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={() => {
          finishDrag();
          setEdgeSpinDir(0);
          setPoppedSlot(null);
        }}
        className="relative mx-auto flex h-[340px] w-full max-w-5xl touch-pan-y items-center justify-center select-none sm:h-[420px]"
      >
        {/* 좌우 끝 룰렛 회전 센서 힌트 (3장 이상일 때 표시) */}
        {count >= 3 && (
          <>
            <button
              type="button"
              aria-label="이전 대표 사진 돌리기"
              onClick={() => setWheelIndex((prev) => prev - 1)}
              className={`absolute left-1 z-40 flex h-11 w-11 items-center justify-center rounded-full border transition sm:left-3 ${
                edgeSpinDir === -1
                  ? 'scale-105 border-ink bg-ink text-canvas shadow-lg'
                  : 'border-line bg-surface/80 text-ink-muted backdrop-blur-sm hover:border-line-strong hover:text-ink'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="다음 대표 사진 돌리기"
              onClick={() => setWheelIndex((prev) => prev + 1)}
              className={`absolute right-1 z-40 flex h-11 w-11 items-center justify-center rounded-full border transition sm:right-3 ${
                edgeSpinDir === 1
                  ? 'scale-105 border-ink bg-ink text-canvas shadow-lg'
                  : 'border-line bg-surface/80 text-ink-muted backdrop-blur-sm hover:border-line-strong hover:text-ink'
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* 부채형 카드 렌더링 */}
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

          const angleDeg = rel * stepDeg;
          const angleRad = (angleDeg * Math.PI) / 180;

          const baseX = Math.sin(angleRad) * radius;
          const baseY =
            (1 - Math.cos(angleRad)) * radius +
            (absRel > halfSpan ? (absRel - halfSpan) * 58 : 0);

          // 선택된 카드 양옆 카드를 살짝 벌려 손에서 카드를 뽑는 느낌 강조
          const neighborSpread =
            poppedSlot !== null && poppedSlot !== slot
              ? slot < poppedSlot
                ? -16
                : 16
              : 0;

          const lift = viewport === 'mobile' ? 34 : 50;
          const popX = isPopped ? Math.sin(angleRad) * lift : 0;
          const popY = isPopped ? -Math.cos(angleRad) * lift - 10 : 0;

          const dims = getCardImageDimensions(
            photo.width,
            photo.height,
            viewport
          );

          const zIndex = isPopped
            ? 80
            : Math.max(1, 40 - Math.round(absRel * 8));

          const cardMeta = [
            photo.focal_length !== null ? `${photo.focal_length}mm` : null,
            photo.aperture !== null ? `f/${photo.aperture}` : null,
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <motion.button
              key={count <= 2 ? `pair-${slot}` : `slot-${slot}`}
              type="button"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && isVisible && edgeSpinDir === 0) {
                  setPoppedSlot(slot);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && poppedSlot === slot) {
                  setPoppedSlot(null);
                }
              }}
              onClick={() => handleCardClick(slot, photo.id)}
              initial={false}
              animate={{
                x: baseX + neighborSpread + popX,
                y: baseY + popY,
                rotate: isPopped ? angleDeg * 0.6 : angleDeg,
                scale: isPopped ? 1.08 : isVisible ? 1 : 0.84,
                opacity: isVisible
                  ? 1
                  : Math.max(0, 1 - (absRel - halfSpan) * 1.45),
              }}
              transition={{
                type: 'spring',
                stiffness: dragStateRef.current.moved ? 420 : 230,
                damping: dragStateRef.current.moved ? 34 : 25,
                mass: 0.85,
              }}
              style={{
                zIndex,
                pointerEvents: isVisible ? 'auto' : 'none',
                boxShadow: 'var(--card-shadow)',
              }}
              className={`group absolute flex flex-col rounded-[4px] border bg-card-mat p-2 pb-2.5 text-left transition-colors ${
                isPopped
                  ? 'border-ink ring-1 ring-ink/30'
                  : 'border-line hover:border-line-strong'
              }`}
            >
              <div
                style={{ width: dims.w, height: dims.h }}
                className="relative overflow-hidden rounded-[2px] bg-surface-muted"
              >
                <img
                  src={getOptimizedImageUrl(photo.image_url, 900)}
                  alt={photo.title ?? `대표 사진 #${deckIdx + 1}`}
                  draggable={false}
                  className="h-full w-full object-contain"
                />

                {isPopped && (
                  <span className="absolute right-2 bottom-2 rounded-full bg-ink/90 px-2.5 py-1 text-[10px] font-medium text-canvas backdrop-blur-sm">
                    {isTouchDevice ? '한 번 더 탭하여 감상 ↘' : '갤러리에서 열기 ↘'}
                  </span>
                )}
              </div>

              <div
                style={{ width: dims.w }}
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
      </div>

      {/* 하단 현재 포커스 사진 정보 및 갤러리 스크롤 안내 */}
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center gap-3 text-center">
        <div className="min-h-[38px]">
          {spotlightPhoto && (
            <>
              <p className="text-sm font-medium text-ink">
                {spotlightPhoto.title || 'Untitled Frame'}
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

        <button
          type="button"
          onClick={onScrollToGallery}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-4 py-1.5 text-xs text-ink-muted backdrop-blur-sm transition hover:border-line-strong hover:text-ink"
        >
          <span>아래 전체 아카이브 둘러보기 ({totalCount}장)</span>
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}