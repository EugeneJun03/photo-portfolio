import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

// ============================================================================
// 녹화 환경 및 시나리오 설정 (부드러운 테마 전환 · 클릭음 전용 타임라인)
// ============================================================================
const CONFIG = {
  targetUrl: process.env.TARGET_URL || 'https://lens-ugene.vercel.app',
  headless: true,
  showTouchIndicator: true,

  // 전체 템포 배율 (1.0 = 약 55~58초)
  paceScale: 1.0,
  includeGalleryScroll: false,

  viewport: { width: 432, height: 768 },
  deviceScaleFactor: 2.5,
  fps: 30,

  scroll: {
    galleryDistance: 4350,
    galleryDurationMs: 4400,
    seriesListDistance: 650,
    seriesListDurationMs: 1800,
    seriesDetailDistance: 3200,
    seriesDetailDurationMs: 4800,
    aboutDistance: 1600,
    aboutDurationMs: 3500,
  },

  outputDir: path.resolve(process.cwd(), 'recordings'),
};

const scaled = (ms) => Math.round(ms * CONFIG.paceScale);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseJpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (
      marker === 0xd8 ||
      marker === 0xd9 ||
      (marker >= 0xd0 && marker <= 0xd7) ||
      marker === 0x01
    ) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return null;
}

async function launchBrowser() {
  const args = [
    '--hide-scrollbars',
    `--force-device-scale-factor=${CONFIG.deviceScaleFactor}`,
    '--window-size=1080,1920',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ];

  try {
    return await chromium.launch({ headless: CONFIG.headless, args });
  } catch {
    console.log('ℹ️ 전용 Chromium 대신 PC에 설치된 Chrome으로 실행합니다...');
    return await chromium.launch({
      channel: 'chrome',
      headless: CONFIG.headless,
      args,
    });
  }
}

async function startScreencastRecorder(context, page, outputPath) {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static 경로를 찾을 수 없습니다.');
  }

  const fps = CONFIG.fps;
  const cdp = await context.newCDPSession(page);

  const encoder = spawn(
    ffmpegPath,
    [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-vf',
      'scale=1080:1920:flags=lanczos,setsar=1',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '10',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      outputPath,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );

  let latestFrame = null;
  let stopping = false;
  let encoderError = null;
  let stderr = '';

  encoder.stderr.on('data', (chunk) => {
    stderr = `${stderr}${chunk.toString()}`.slice(-8000);
  });
  encoder.on('error', (err) => {
    encoderError = err;
    stopping = true;
  });
  encoder.stdin.on('error', (err) => {
    if (!stopping) encoderError = err;
    stopping = true;
  });

  const encoderClosed = new Promise((resolve) => {
    encoder.once('close', (code, signal) => resolve({ code, signal }));
  });

  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    latestFrame = Buffer.from(data, 'base64');
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });

  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 96,
    maxWidth: 1080,
    maxHeight: 1920,
    everyNthFrame: 1,
  });

  await page
    .evaluate(() => {
      document.documentElement.dataset.reelCapture = String(Date.now());
    })
    .catch(() => {});

  const waitDeadline = Date.now() + 2000;
  while (!latestFrame && Date.now() < waitDeadline) {
    await sleep(20);
  }
  if (!latestFrame) {
    latestFrame = await page.screenshot({
      type: 'jpeg',
      quality: 96,
      scale: 'device',
    });
  }

  const dims = parseJpegDimensions(latestFrame);
  if (dims) {
    console.log(
      `📐 GPU 캡처 스트림 해상도: ${dims.width}x${dims.height} @ ${fps}fps CFR`
    );
  }

  const startedAt = performance.now();
  let framesWritten = 0;

  const feederLoop = (async () => {
    while (!stopping) {
      const elapsedSec = (performance.now() - startedAt) / 1000;
      const targetFrames = Math.floor(elapsedSec * fps) + 1;

      while (!stopping && latestFrame && framesWritten < targetFrames) {
        framesWritten += 1;
        if (!encoder.stdin.write(latestFrame)) {
          await Promise.race([once(encoder.stdin, 'drain'), encoderClosed]);
        }
      }
      await sleep(10);
    }
  })();

  return {
    elapsedSec() {
      return Number(((performance.now() - startedAt) / 1000).toFixed(3));
    },
    async stop() {
      stopping = true;
      await feederLoop;
      await cdp.send('Page.stopScreencast').catch(() => {});
      await cdp.detach().catch(() => {});

      if (!encoder.stdin.destroyed) {
        encoder.stdin.end();
      }
      const { code, signal } = await encoderClosed;
      if (encoderError) throw encoderError;
      if (code !== 0) {
        throw new Error(
          `FFmpeg 인코딩 실패 (${signal || `exit ${code}`}): ${stderr}`
        );
      }
    },
  };
}

/**
 * Framer Motion 애니메이션을 방해하지 않으면서(:where 명시도 0) 다크->화이트 배경 전환만 부드럽게 보정
 */
async function ensureSmoothSurfaceTransitions(page) {
  await page
    .evaluate(() => {
      if (document.getElementById('__reel-smooth-theme')) return;
      const style = document.createElement('style');
      style.id = '__reel-smooth-theme';
      style.textContent = `
        :where(html, body, header, main, section, footer) {
          transition: background-color 460ms cubic-bezier(0.22, 1, 0.36, 1),
                      border-color 460ms cubic-bezier(0.22, 1, 0.36, 1),
                      color 340ms ease;
        }
      `;
      document.head.appendChild(style);
    })
    .catch(() => {});
}

async function preloadAllImages(page, timeoutMs = 7000) {
  await ensureSmoothSurfaceTransitions(page);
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
            const remaining = Math.max(100, deadline - Date.now());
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
    }, timeoutMs)
    .catch(() => {});
}

async function holdAndPreload(page, holdMs, preloadTimeoutMs = 5000) {
  await Promise.all([
    sleep(scaled(holdMs)),
    preloadAllImages(page, preloadTimeoutMs),
  ]);
}

async function ensureTouchDot(page) {
  if (!CONFIG.showTouchIndicator) return;

  await page
    .evaluate(() => {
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
        background: 'rgba(24, 24, 27, 0.24)',
        border: '2px solid rgba(255, 255, 255, 0.95)',
        boxShadow:
          '0 0 0 1.5px rgba(24, 24, 27, 0.5), 0 4px 14px rgba(0, 0, 0, 0.3)',
        backdropFilter: 'blur(2px)',
        pointerEvents: 'none',
        zIndex: '2147483647',
        opacity: '0',
        transform: 'translate3d(216px, 384px, 0) scale(1)',
        transition:
          'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
      });
      document.body.appendChild(dot);
    })
    .catch(() => {});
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

async function smoothTap(page, locator, afterWaitMs = 1200, options = {}) {
  await locator.waitFor({ state: 'visible', timeout: 7000 });
  let box = await locator.boundingBox();
  if (!box) return false;

  if (
    options.avoidHeader &&
    (box.y < 68 || box.y + box.height > CONFIG.viewport.height - 20)
  ) {
    await rafSmoothScroll(page, box.y - 160, scaled(650));
    await sleep(scaled(220));
    box = await locator.boundingBox();
    if (!box) return false;
  }

  const cx = box.x + box.width / 2;
  const cy = Math.min(
    Math.max(box.y + Math.min(box.height / 2, 110), 18),
    CONFIG.viewport.height - 18
  );

  await moveTouchDot(page, cx, cy, 1, true);
  await sleep(scaled(540));

  await moveTouchDot(page, cx, cy, 0.78, true);
  await sleep(scaled(130));

  if (typeof options.onClickMoment === 'function') {
    options.onClickMoment();
  }
  await page.mouse.click(cx, cy);

  await moveTouchDot(page, cx, cy, 1.08, true);
  await sleep(scaled(250));
  await hideTouchDot(page);

  if (afterWaitMs > 0) {
    await sleep(scaled(afterWaitMs));
  }
  return true;
}

async function smoothSwipeStage(
  page,
  locator,
  fromRatioX,
  toRatioX,
  durationMs = 900
) {
  const box = await locator.boundingBox();
  if (!box) return;

  const startX = box.x + box.width * fromRatioX;
  const endX = box.x + box.width * toRatioX;
  const y = box.y + box.height * 0.52;
  const actualDuration = scaled(durationMs);

  if (CONFIG.showTouchIndicator) {
    await ensureTouchDot(page);
    await page
      .evaluate(() => {
        const dot = document.getElementById('__reel-touch-dot');
        if (dot) dot.style.transition = 'opacity 200ms ease';
      })
      .catch(() => {});
  }

  await moveTouchDot(page, startX, y, 1, true);
  await sleep(scaled(380));

  await page.mouse.move(startX, y);
  await page.mouse.down();
  await moveTouchDot(page, startX, y, 0.86, true);

  const swipeStarted = performance.now();
  while (true) {
    const t = Math.min(1, (performance.now() - swipeStarted) / actualDuration);
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    const curX = startX + (endX - startX) * eased;
    await page.mouse.move(curX, y);
    await moveTouchDot(page, curX, y, 0.86, true);
    if (t >= 1) break;
    await sleep(14);
  }

  await page.mouse.up();
  await sleep(scaled(140));
  await hideTouchDot(page);

  if (CONFIG.showTouchIndicator) {
    await page
      .evaluate(() => {
        const dot = document.getElementById('__reel-touch-dot');
        if (dot) {
          dot.style.transition =
            'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease';
        }
      })
      .catch(() => {});
  }
}

async function rafSmoothScroll(page, totalDeltaY, durationMs = 3500) {
  const targetDuration = scaled(durationMs);
  await page
    .evaluate(
      ({ deltaY, duration }) =>
        new Promise((resolve) => {
          const startY = window.scrollY;
          const maxScroll = Math.max(
            0,
            document.documentElement.scrollHeight - window.innerHeight
          );
          const targetY = Math.max(
            0,
            Math.min(maxScroll, startY + deltaY)
          );
          const actualDelta = targetY - startY;

          if (Math.abs(actualDelta) < 6 || duration <= 0) {
            window.scrollTo(0, targetY);
            resolve();
            return;
          }

          const ratio = Math.min(
            1,
            Math.abs(actualDelta) / Math.max(1, Math.abs(deltaY))
          );
          const adjustedDuration = Math.round(
            duration * (0.4 + 0.6 * ratio)
          );

          const t0 = performance.now();
          function step(now) {
            const p = Math.min(1, (now - t0) / adjustedDuration);
            const eased = 0.5 - 0.5 * Math.cos(Math.PI * p);
            window.scrollTo(0, startY + actualDelta * eased);
            if (p < 1) {
              window.requestAnimationFrame(step);
            } else {
              resolve();
            }
          }
          window.requestAnimationFrame(step);
        }),
      { deltaY: totalDeltaY, duration: targetDuration }
    )
    .catch(() => {});
}

async function run() {
  fs.mkdirSync(CONFIG.outputDir, { recursive: true });
  console.log(
    `\n🎬 [${CONFIG.targetUrl}] 부드러운 전환 모드로 고화질 릴스 녹화를 준비합니다...`
  );

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: CONFIG.viewport,
    deviceScaleFactor: CONFIG.deviceScaleFactor,
    locale: 'ko-KR',
    colorScheme: 'dark',
  });

  const page = await context.newPage();

  await page.goto(CONFIG.targetUrl, { waitUntil: 'networkidle' });
  await preloadAllImages(page, 9000);
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await sleep(750);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const finalMp4Path = path.join(
    CONFIG.outputDir,
    `lens-ugene-reel-${stamp}.mp4`
  );
  const timelineJsonPath = path.join(
    CONFIG.outputDir,
    `lens-ugene-reel-${stamp}.timeline.json`
  );

  const timeline = {
    scenes: [],
    deadZones: [],
    flashes: [],
    shutterTimes: [],
    tapTimes: [],
  };

  const recorder = await startScreencastRecorder(context, page, finalMp4Path);
  const recordTap = () => timeline.tapTimes.push(recorder.elapsedSec());

  const recordNetworkStallIfLong = (waitStartSec, waitEndSec) => {
    if (waitEndSec - waitStartSec >= 1.3) {
      timeline.deadZones.push({
        start: Number((waitStartSec + 0.35).toFixed(3)),
        end: Number((waitEndSec - 0.25).toFixed(3)),
      });
    }
  };

  console.log('▶️ 선로딩 완료 — 시나리오 녹화를 시작합니다!');

  // 1. 원래 갤러리(/) 진입 화면 & 히어로카드 동작
  const s1Start = recorder.elapsedSec();
  console.log('  1/6 원래 갤러리 메인 감상 & 히어로카드 좌우 스와이프');
  await sleep(scaled(1900));

  const heroStage = page.locator('.touch-pan-y').first();
  if ((await heroStage.count()) > 0) {
    recordTap();
    await smoothSwipeStage(page, heroStage, 0.8, 0.2, 920);
    await sleep(scaled(1750));

    recordTap();
    await smoothSwipeStage(page, heroStage, 0.22, 0.78, 920);
    await sleep(scaled(1650));

    recordTap();
    await smoothSwipeStage(page, heroStage, 0.72, 0.32, 850);
    await sleep(scaled(1300));
  }
  timeline.scenes.push({
    id: 'hero',
    start: s1Start,
    end: recorder.elapsedSec(),
  });

  // 2. 화이트 모드 변경 & 언어 영어(EN)로 변경 (플래시·셔터 없이 부드러운 배경 전환 + 클릭음)
  const s2Start = recorder.elapsedSec();
  console.log('  2/6 화이트 모드 전환 & 영어(EN) 전환');

  const themeBtn = page
    .locator(
      'header button[aria-label*="테마"], header button[aria-label*="theme" i]'
    )
    .first();
  if ((await themeBtn.count()) > 0) {
    await smoothTap(page, themeBtn, 2350, { onClickMoment: recordTap });
  }

  const langBtn = page
    .locator(
      'header button[aria-label="Switch to English"], header button[aria-label="한국어로 전환"]'
    )
    .first();
  if ((await langBtn.count()) > 0) {
    await smoothTap(page, langBtn, 2350, { onClickMoment: recordTap });
  }
  timeline.scenes.push({
    id: 'themeLang',
    start: s2Start,
    end: recorder.elapsedSec(),
  });

  // 3. I'm Feeling Lucky! 랜덤 뽑기
  const s3Start = recorder.elapsedSec();
  console.log("  3/6 I'm Feeling Lucky! 아카이브 룰렛 랜덤 뽑기 및 감상");

  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  const luckyBtn = page
    .locator(
      'button:has-text("Feeling Lucky"), button[aria-label*="roulette" i], button[aria-label*="룰렛"]'
    )
    .first();

  if ((await luckyBtn.count()) > 0) {
    await smoothTap(page, luckyBtn, 250, { onClickMoment: recordTap });

    const exifBtn = page.locator('button:has-text("EXIF")').first();
    await exifBtn.waitFor({ state: 'visible', timeout: 9500 }).catch(() => {});

    await holdAndPreload(page, 5000, 3500);

    const closeBtn = page
      .locator('button[aria-label="Close"], button[aria-label="닫기"]')
      .first();
    if ((await closeBtn.count()) > 0) {
      await smoothTap(page, closeBtn, 1800, { onClickMoment: recordTap });
    }
  }
  timeline.scenes.push({
    id: 'lucky',
    start: s3Start,
    end: recorder.elapsedSec(),
  });

  if (CONFIG.includeGalleryScroll) {
    const sgStart = recorder.elapsedSec();
    console.log("  [+] 갤러리 'Landscape' 필터 전환 및 저속 스크롤");
    const landscapeBtn = page
      .getByRole('button', { name: /^(Landscape|풍경)$/i })
      .first();
    if ((await landscapeBtn.count()) > 0) {
      await smoothTap(page, landscapeBtn, 1400, {
        avoidHeader: true,
        onClickMoment: recordTap,
      });
      await preloadAllImages(page, 3500);
    }
    await rafSmoothScroll(
      page,
      CONFIG.scroll.galleryDistance,
      CONFIG.scroll.galleryDurationMs
    );
    await sleep(scaled(1600));
    timeline.scenes.push({
      id: 'gallery',
      start: sgStart,
      end: recorder.elapsedSec(),
    });
  }

  // 4. Series 방문 및 저속 스크롤
  console.log('  4/6 Series 방문 및 연작 스토리 여유 있는 스크롤');
  const seriesNav = page.locator('header nav a[href="/series"]').first();
  if ((await seriesNav.count()) > 0) {
    const navBox = await seriesNav.boundingBox();
    if (!navBox || navBox.y < 0) {
      await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
      await sleep(scaled(300));
    }

    await smoothTap(page, seriesNav, 260, { onClickMoment: recordTap });
    const seriesWaitStart = recorder.elapsedSec();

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

    const seriesWaitEnd = recorder.elapsedSec();
    recordNetworkStallIfLong(seriesWaitStart, seriesWaitEnd);

    const s4Start = seriesWaitEnd;
    await holdAndPreload(page, 1850, 5000);

    const seriesListRoom = await page
      .evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight
      )
      .catch(() => 0);

    if (seriesListRoom > 200) {
      await rafSmoothScroll(
        page,
        Math.min(seriesListRoom, CONFIG.scroll.seriesListDistance),
        CONFIG.scroll.seriesListDurationMs
      );
      await sleep(scaled(1200));
    } else {
      await sleep(scaled(800));
    }

    const cardCount = await seriesCards.count();
    if (cardCount > 0) {
      let targetCard = seriesCards.first();
      for (let i = 0; i < cardCount; i++) {
        const candidate = seriesCards.nth(i);
        const box = await candidate.boundingBox();
        if (box && box.y >= 70 && box.y < CONFIG.viewport.height - 90) {
          targetCard = candidate;
          break;
        }
      }

      await smoothTap(page, targetCard, 260, {
        avoidHeader: true,
        onClickMoment: recordTap,
      });
      const detailWaitStart = recorder.elapsedSec();

      await page
        .waitForURL(
          (url) =>
            url.pathname.startsWith('/series/') && url.pathname !== '/series',
          { timeout: 10000 }
        )
        .catch(() => {});

      await page
        .locator('main img')
        .first()
        .waitFor({ state: 'visible', timeout: 7000 })
        .catch(() => {});

      const detailWaitEnd = recorder.elapsedSec();
      recordNetworkStallIfLong(detailWaitStart, detailWaitEnd);

      await holdAndPreload(page, 1900, 6500);

      await rafSmoothScroll(
        page,
        CONFIG.scroll.seriesDetailDistance,
        CONFIG.scroll.seriesDetailDurationMs
      );
      await sleep(scaled(1850));
    }

    timeline.scenes.push({
      id: 'series',
      start: s4Start,
      end: recorder.elapsedSec(),
    });
  }

  // 5. About 방문 및 저속 스크롤
  console.log('  5/6 About 방문 및 통계·장비 저속 스크롤');
  const aboutNav = page.locator('header nav a[href="/about"]').first();
  if ((await aboutNav.count()) > 0) {
    await smoothTap(page, aboutNav, 260, { onClickMoment: recordTap });
    const aboutWaitStart = recorder.elapsedSec();

    await page
      .waitForURL((url) => url.pathname === '/about', { timeout: 10000 })
      .catch(() => {});

    const aboutWaitEnd = recorder.elapsedSec();
    recordNetworkStallIfLong(aboutWaitStart, aboutWaitEnd);

    const s5Start = aboutWaitEnd;
    await holdAndPreload(page, 1900, 4500);

    await rafSmoothScroll(
      page,
      CONFIG.scroll.aboutDistance,
      CONFIG.scroll.aboutDurationMs
    );
    await sleep(scaled(2000));

    timeline.scenes.push({
      id: 'about',
      start: s5Start,
      end: recorder.elapsedSec(),
    });
  }

  // 6. 처음 갤러리 화면(/) 복귀 후 마무리
  console.log('  6/6 처음 갤러리 화면(/)으로 복귀 후 여운 남기며 종료');
  const galleryNav = page.locator('header nav a[href="/"]').first();
  const homeTarget =
    (await galleryNav.count()) > 0
      ? galleryNav
      : page.locator('header a[href="/"]').first();

  if ((await homeTarget.count()) > 0) {
    await smoothTap(page, homeTarget, 260, { onClickMoment: recordTap });
    const homeWaitStart = recorder.elapsedSec();

    await page
      .waitForURL((url) => url.pathname === '/', { timeout: 10000 })
      .catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});

    const homeWaitEnd = recorder.elapsedSec();
    recordNetworkStallIfLong(homeWaitStart, homeWaitEnd);

    const s6Start = homeWaitEnd;
    await holdAndPreload(page, 4200, 4000);

    timeline.scenes.push({
      id: 'outro',
      start: s6Start,
      end: recorder.elapsedSec(),
    });
  } else {
    await sleep(scaled(3500));
  }

  timeline.totalRawDuration = recorder.elapsedSec();
  await recorder.stop();
  await context.close();
  await browser.close();

  fs.writeFileSync(timelineJsonPath, JSON.stringify(timeline, null, 2), 'utf8');

  console.log(
    `\n✅ 고화질 원본 녹화 완료! (총 길이: ${timeline.totalRawDuration.toFixed(
      1
    )}초)`
  );
  console.log(`📁 영상 파일: ${finalMp4Path}`);
  console.log(`🧭 타임라인 : ${timelineJsonPath}\n`);
}

run().catch((err) => {
  console.error('\n❌ 녹화 중 오류가 발생했습니다:', err);
  process.exit(1);
});