import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================================
// 녹화 환경 및 구간별 스크롤 속도·깊이 설정
// ============================================================================
const CONFIG = {
  targetUrl: process.env.TARGET_URL || 'https://lens-ugene.vercel.app',
  showBrowserWindow: true,
  showTouchIndicator: true,

  // 모바일(640px 미만) 레이아웃 + 9:16 세로 비율
  viewport: { width: 396, height: 704 },
  deviceScaleFactor: 3,

  // 구간별 스크롤 깊이(px) 및 소요 시간(ms)
  scroll: {
    galleryDistance: 4350, // 기존 2900에서 1.5배 더 깊게 스크롤
    galleryDurationMs: 1400,
    seriesListDistance: 850, // /series 목록 화면에 여백이 있을 때 가볍게 스크롤
    seriesListDurationMs: 650,
    seriesDetailDistance: 3200, // 연작 상세 스토리 심층 스크롤
    seriesDetailDurationMs: 1200,
    aboutDistance: 1600, // 소개 페이지 하단 통계·장비까지 스크롤
    aboutDurationMs: 950,
  },

  outputDir: path.resolve(process.cwd(), 'recordings'),
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 전용 Chromium이 없으면 PC에 설치된 일반 Chrome으로 자동 실행
 */
async function launchBrowser() {
  try {
    return await chromium.launch({
      headless: !CONFIG.showBrowserWindow,
    });
  } catch {
    console.log('ℹ️ 전용 Chromium 대신 PC에 설치된 Chrome으로 실행합니다...');
    return await chromium.launch({
      channel: 'chrome',
      headless: !CONFIG.showBrowserWindow,
    });
  }
}

/**
 * 페이지 내 lazy 이미지를 모두 즉시 로딩시키고 Lenis 스크롤 높이를 갱신
 */
async function preloadAllImages(page, timeoutMs = 7500) {
  await page
    .evaluate(async (timeout) => {
      const deadline = Date.now() + timeout;
      const imgs = Array.from(document.querySelectorAll('img'));

      for (const img of imgs) {
        if (img.loading === 'lazy') {
          img.loading = 'eager';
        }
      }

      await Promise.all(
        imgs.map((img) => {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          return new Promise((resolve) => {
            const remaining = Math.max(120, deadline - Date.now());
            const timer = setTimeout(resolve, remaining);
            const done = () => {
              clearTimeout(timer);
              resolve();
            };
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
        })
      );

      // 이미지 로딩 후 Lenis 등 부드러운 스크롤 라이브러리가 전체 높이를 재계산하도록 유도
      window.dispatchEvent(new Event('resize'));
    }, timeoutMs)
    .catch(() => {});
}

/**
 * 가상 터치 포인터 엘리먼트 주입 및 제어
 */
async function ensureTouchDot(page) {
  if (!CONFIG.showTouchIndicator) return;

  await page.evaluate(() => {
    if (document.getElementById('__reel-touch-dot')) return;

    const dot = document.createElement('div');
    dot.id = '__reel-touch-dot';
    Object.assign(dot.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      width: '28px',
      height: '28px',
      marginLeft: '-14px',
      marginTop: '-14px',
      borderRadius: '9999px',
      background: 'rgba(128, 128, 128, 0.25)',
      border: '1.5px solid rgba(255, 255, 255, 0.92)',
      boxShadow: '0 2px 12px rgba(0, 0, 0, 0.35)',
      backdropFilter: 'blur(2px)',
      pointerEvents: 'none',
      zIndex: '2147483647',
      opacity: '0',
      transform: 'translate3d(198px, 352px, 0) scale(1)',
      transition:
        'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
    });
    document.body.appendChild(dot);
  });
}

async function moveTouchDot(page, x, y, scale = 1, visible = true) {
  if (!CONFIG.showTouchIndicator) return;
  await ensureTouchDot(page);
  await page
    .evaluate(
      ({ tx, ty, s, vis }) => {
        const dot = document.getElementById('__reel-touch-dot');
        if (!dot) return;
        dot.style.opacity = vis ? '1' : '0';
        dot.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(
          ty
        )}px, 0) scale(${s})`;
      },
      { tx: x, ty: y, s: scale, vis: visible }
    )
    .catch(() => {});
}

async function hideTouchDot(page) {
  if (!CONFIG.showTouchIndicator) return;
  await page
    .evaluate(() => {
      const dot = document.getElementById('__reel-touch-dot');
      if (dot) dot.style.opacity = '0';
    })
    .catch(() => {});
}

/**
 * 대상 요소로 포인터를 이동한 뒤 탭 클릭 연출
 */
async function smoothTap(page, locator, afterWaitMs = 600, options = {}) {
  await locator.waitFor({ state: 'visible', timeout: 7000 });
  let box = await locator.boundingBox();
  if (!box) return false;

  if (
    options.avoidHeader &&
    (box.y < 68 || box.y + box.height > CONFIG.viewport.height - 20)
  ) {
    await page.mouse.move(
      CONFIG.viewport.width / 2,
      CONFIG.viewport.height * 0.55
    );
    await page.mouse.wheel(0, box.y - 140);
    await sleep(380);
    box = await locator.boundingBox();
    if (!box) return false;
  }

  const cx = box.x + box.width / 2;
  const cy = Math.min(
    Math.max(box.y + Math.min(box.height / 2, 120), 20),
    CONFIG.viewport.height - 20
  );

  await moveTouchDot(page, cx, cy, 1, true);
  await sleep(290);

  await moveTouchDot(page, cx, cy, 0.78, true);
  await sleep(85);
  await page.mouse.click(cx, cy);
  await moveTouchDot(page, cx, cy, 1.08, true);
  await sleep(150);
  await hideTouchDot(page);

  if (afterWaitMs > 0) {
    await sleep(afterWaitMs);
  }
  return true;
}

/**
 * 히어로 부채꼴 카드덱 좌우 스와이프 연출
 */
async function smoothSwipeStage(page, locator, fromRatioX, toRatioX) {
  const box = await locator.boundingBox();
  if (!box) return;

  const startX = box.x + box.width * fromRatioX;
  const endX = box.x + box.width * toRatioX;
  const y = box.y + box.height * 0.52;

  if (CONFIG.showTouchIndicator) {
    await ensureTouchDot(page);
    await page.evaluate(() => {
      const dot = document.getElementById('__reel-touch-dot');
      if (dot) dot.style.transition = 'opacity 160ms ease';
    });
  }

  await moveTouchDot(page, startX, y, 1, true);
  await sleep(180);

  await page.mouse.move(startX, y);
  await page.mouse.down();
  await moveTouchDot(page, startX, y, 0.85, true);

  const steps = 22;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const eased = 1 - Math.pow(1 - t, 2.2);
    const curX = startX + (endX - startX) * eased;
    await page.mouse.move(curX, y);
    await moveTouchDot(page, curX, y, 0.85, true);
    await sleep(16);
  }

  await page.mouse.up();
  await hideTouchDot(page);

  if (CONFIG.showTouchIndicator) {
    await page.evaluate(() => {
      const dot = document.getElementById('__reel-touch-dot');
      if (dot) {
        dot.style.transition =
          'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease';
      }
    });
  }
}

/**
 * 60fps 가속·감속 스크롤 (휠 이벤트가 먹히지 않는 전환 직후에도 폴백으로 확실히 스크롤)
 */
async function smoothWheelScroll(page, totalDeltaY, durationMs = 1100) {
  await page.mouse.move(
    CONFIG.viewport.width / 2,
    CONFIG.viewport.height * 0.55
  );

  const initialY = await page.evaluate(() => window.scrollY).catch(() => 0);

  const frameMs = 16;
  const frames = Math.max(16, Math.round(durationMs / frameMs));
  const rawWeights = [];
  let weightSum = 0;

  for (let i = 0; i < frames; i++) {
    const progress = (i + 0.5) / frames;
    const w = Math.pow(Math.sin(progress * Math.PI), 0.85);
    rawWeights.push(w);
    weightSum += w;
  }

  let useFallbackScrollBy = false;

  for (let i = 0; i < frames; i++) {
    const stepY = (totalDeltaY * rawWeights[i]) / weightSum;

    if (!useFallbackScrollBy) {
      await page.mouse.wheel(0, stepY);
      // 초반 6프레임 동안 휠 스크롤이 전혀 반영되지 않으면 window.scrollBy로 즉시 보강
      if (i === 5) {
        const checkY = await page
          .evaluate(() => ({
            y: window.scrollY,
            max: document.documentElement.scrollHeight - window.innerHeight,
          }))
          .catch(() => ({ y: initialY, max: 0 }));

        if (checkY.max > 40 && Math.abs(checkY.y - initialY) < 3) {
          useFallbackScrollBy = true;
        }
      }
    } else {
      await page
        .evaluate((dy) => window.scrollBy(0, dy), stepY)
        .catch(() => {});
    }

    await sleep(frameMs);
  }
}

async function run() {
  fs.mkdirSync(CONFIG.outputDir, { recursive: true });

  console.log(`\n🎬 [${CONFIG.targetUrl}] 릴스 자동 녹화를 준비합니다...`);

  const browser = await launchBrowser();

  const recordWidth = CONFIG.viewport.width * CONFIG.deviceScaleFactor;
  const recordHeight = CONFIG.viewport.height * CONFIG.deviceScaleFactor;

  const contextCreatedAt = Date.now();
  const context = await browser.newContext({
    viewport: CONFIG.viewport,
    deviceScaleFactor: CONFIG.deviceScaleFactor,
    locale: 'ko-KR',
    colorScheme: 'dark',
    recordVideo: {
      dir: CONFIG.outputDir,
      size: { width: recordWidth, height: recordHeight },
    },
  });

  const page = await context.newPage();

  // 0. 초기 접속 및 하단 갤러리 이미지 사전 로딩 (이 대기 구간은 MP4 변환 시 앞부분 자동 컷팅)
  await page.goto(CONFIG.targetUrl, { waitUntil: 'networkidle' });
  await preloadAllImages(page, 9000);
  await sleep(700);

  const actionStartedAt = Date.now();
  console.log('▶️ 전체 사진 선로딩 완료 — 시나리오 녹화 시작!');

  // --------------------------------------------------------------------------
  // 장면 1: 메인 히어로 부채꼴 카드덱 스와이프 (다크 모드)
  // --------------------------------------------------------------------------
  await sleep(700);
  const heroStage = page.locator('.touch-pan-y').first();
  if ((await heroStage.count()) > 0) {
    console.log('  1/6 히어로 부채꼴 카드덱 스와이프');
    await smoothSwipeStage(page, heroStage, 0.78, 0.24);
    await sleep(620);
    await smoothSwipeStage(page, heroStage, 0.26, 0.72);
    await sleep(520);
  }

  // --------------------------------------------------------------------------
  // 장면 2: I'm Feeling Lucky! 아카이브 룰렛 추첨 & 확대 뷰어
  // --------------------------------------------------------------------------
  const luckyBtn = page.getByRole('button', { name: /Feeling Lucky/i });
  if ((await luckyBtn.count()) > 0) {
    console.log("  2/6 I'm Feeling Lucky! 룰렛 회전 및 확대 뷰어 오픈");
    await smoothTap(page, luckyBtn, 200);

    const exifBtn = page.locator('button:has-text("EXIF")').first();
    await exifBtn.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
    await preloadAllImages(page, 3500);

    await sleep(2250);

    const closeBtn = page
      .locator('button[aria-label="닫기"], button[aria-label="Close"]')
      .first();
    if ((await closeBtn.count()) > 0) {
      await smoothTap(page, closeBtn, 480);
    }
  }

  // --------------------------------------------------------------------------
  // 장면 3: 다크 → 화이트(라이트) 테마 전환 & KO → EN 전환 (이후 끝까지 화이트 유지)
  // --------------------------------------------------------------------------
  console.log('  3/6 화이트 모드 전환 및 한국어 → 영어 원터치 전환');
  const themeBtn = page
    .locator(
      'header button[aria-label*="테마"], header button[aria-label*="theme"]'
    )
    .first();
  if ((await themeBtn.count()) > 0) {
    await smoothTap(page, themeBtn, 800);
  }

  const langBtn = page
    .locator(
      'header button[aria-label="Switch to English"], header button[aria-label="한국어로 전환"]'
    )
    .first();
  if ((await langBtn.count()) > 0) {
    await smoothTap(page, langBtn, 800);
  }

  // --------------------------------------------------------------------------
  // 장면 4: 갤러리 이동 → '풍경(Landscape)' 탭 전환 → 1.5배 더 깊은 스크롤 (4,350px)
  // --------------------------------------------------------------------------
  console.log("  4/6 갤러리 '풍경(Landscape)' 탭 전환 후 1.5배 심층 스크롤");
  const exploreBtn = page
    .locator(
      'button:has-text("Explore Full Archive"), button:has-text("전체 아카이브 둘러보기")'
    )
    .first();
  if ((await exploreBtn.count()) > 0) {
    await smoothTap(page, exploreBtn, 950);
  }

  const landscapeBtn = page
    .getByRole('button', { name: /^(Landscape|풍경)$/i })
    .first();
  if ((await landscapeBtn.count()) > 0) {
    await smoothTap(page, landscapeBtn, 550, { avoidHeader: true });
    await preloadAllImages(page, 3500);
  }

  await smoothWheelScroll(
    page,
    CONFIG.scroll.galleryDistance,
    CONFIG.scroll.galleryDurationMs
  );
  await sleep(600);

  // --------------------------------------------------------------------------
  // 장면 5: Series 페이지 이동 완료 대기 → 목록/연작 상세 스토리 스크롤
  // --------------------------------------------------------------------------
  console.log('  5/6 Series 페이지 진입 및 연작 스토리 스크롤');
  const seriesNav = page.locator('header nav a[href="/series"]').first();
  if ((await seriesNav.count()) > 0) {
    await smoothTap(page, seriesNav, 250);

    // Next.js 서버 컴포넌트(/series) 전환이 완료될 때까지 정확히 대기
    await page
      .waitForURL((url) => url.pathname === '/series', { timeout: 10000 })
      .catch(() => {});

    const seriesCards = page.locator(
      'a[href^="/series/"]:not([href="/series"])'
    );
    await seriesCards
      .first()
      .waitFor({ state: 'visible', timeout: 7000 })
      .catch(() => {});
    await preloadAllImages(page, 5000);
    await sleep(350);

    // 연작 목록 자체가 길면 목록도 가볍게 먼저 스크롤해 보여줌
    const seriesListRoom = await page
      .evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight
      )
      .catch(() => 0);

    if (seriesListRoom > 220) {
      await smoothWheelScroll(
        page,
        Math.min(seriesListRoom, CONFIG.scroll.seriesListDistance),
        CONFIG.scroll.seriesListDurationMs
      );
      await sleep(380);
    }

    // 현재 화면 안에 보이는 연작 카드를 골라 클릭 후 상세 페이지(/series/[slug]) 진입
    const cardCount = await seriesCards.count();
    if (cardCount > 0) {
      let targetCard = seriesCards.first();
      for (let i = 0; i < cardCount; i++) {
        const candidate = seriesCards.nth(i);
        const box = await candidate.boundingBox();
        if (box && box.y >= 72 && box.y < CONFIG.viewport.height - 100) {
          targetCard = candidate;
          break;
        }
      }

      await smoothTap(page, targetCard, 250, { avoidHeader: true });

      await page
        .waitForURL(
          (url) =>
            url.pathname.startsWith('/series/') && url.pathname !== '/series',
          { timeout: 10000 }
        )
        .catch(() => {});

      await sleep(300);
      await preloadAllImages(page, 6000);
      await sleep(400);

      // 연작 상세 페이지에서 사진과 스토리를 깊게 스크롤
      await smoothWheelScroll(
        page,
        CONFIG.scroll.seriesDetailDistance,
        CONFIG.scroll.seriesDetailDurationMs
      );
      await sleep(600);
    }
  }

  // --------------------------------------------------------------------------
  // 장면 6: About 페이지 스크롤 → 화이트 모드 그대로 처음 메인 화면(/)으로 복귀해 마무리
  // --------------------------------------------------------------------------
  console.log('  6/6 About 스크롤 후 화이트 모드 그대로 처음 홈 화면 복귀 마무리');
  const aboutNav = page.locator('header nav a[href="/about"]').first();
  if ((await aboutNav.count()) > 0) {
    await smoothTap(page, aboutNav, 250);
    await page
      .waitForURL((url) => url.pathname === '/about', { timeout: 10000 })
      .catch(() => {});
    await preloadAllImages(page, 4000);
    await sleep(400);

    await smoothWheelScroll(
      page,
      CONFIG.scroll.aboutDistance,
      CONFIG.scroll.aboutDurationMs
    );
    await sleep(650);
  }

  // 상단 뷰파인더 브랜드 로고를 탭해 화이트 모드 그대로 처음 메인 화면(/)으로 복귀
  const homeLogo = page.locator('header a[href="/"]').first();
  if ((await homeLogo.count()) > 0) {
    await smoothTap(page, homeLogo, 250);
    await page
      .waitForURL((url) => url.pathname === '/', { timeout: 10000 })
      .catch(() => {});

    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    await preloadAllImages(page, 4000);

    // 화이트 모드로 펼쳐진 메인 히어로 카드덱 여운을 남기며 엔딩
    await sleep(1400);
  } else {
    await sleep(1200);
  }

  const video = page.video();
  await context.close();
  await browser.close();

  if (!video) {
    throw new Error('녹화된 비디오 파일을 찾을 수 없습니다.');
  }

  const rawWebmPath = await video.path();
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .slice(0, 19);
  const finalMp4Path = path.join(
    CONFIG.outputDir,
    `lens-ugene-reel-${timestamp}.mp4`
  );

  const trimSeconds = Math.max(
    0,
    (actionStartedAt - contextCreatedAt) / 1000 - 0.15
  ).toFixed(2);

  if (ffmpegPath) {
    console.log('🎞️ 인스타그램 릴스 규격(1080x1920 MP4)으로 변환 중...');
    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-ss',
        trimSeconds,
        '-i',
        rawWebmPath,
        '-vf',
        'scale=1080:1920:flags=lanczos,setsar=1',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '18',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        finalMp4Path,
      ],
      { stdio: 'ignore' }
    );

    fs.unlinkSync(rawWebmPath);
    console.log(`\n✅ 릴스 영상 생성 완료!\n📁 파일 위치: ${finalMp4Path}\n`);
  } else {
    console.log(
      `\n⚠️ ffmpeg를 찾지 못해 원본 WebM으로 저장되었습니다: ${rawWebmPath}\n`
    );
  }
}

run().catch((err) => {
  console.error('\n❌ 녹화 중 오류가 발생했습니다:', err);
  process.exit(1);
});