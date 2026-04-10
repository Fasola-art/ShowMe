#!/usr/bin/env node

// ShowMe 슬라이드 개별 캡처 스크립트
// 사용법: node capture-slides.mjs <slide-html-path> [output-dir]
// 출력: stdout에 JSON 배열 (캡처된 PNG 경로 목록)

import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'fs';
import { resolve, basename } from 'path';
import { tmpdir } from 'os';

const VIEWPORT = { width: 1440, height: 900 };
const ANIMATION_WAIT_MS = 700;  // CSS transition 완료 대기
const SAFETY_TIMEOUT_MS = 3000; // 최대 대기 (슬라이드 엔진 안전 타이머와 동일)

async function waitForAnimations(page) {
  // WAAPI 애니메이션 완료 대기
  try {
    await page.evaluate(() => {
      const animations = document.getAnimations();
      if (animations.length === 0) return Promise.resolve();
      return Promise.all(animations.map(a => a.finished.catch(() => {})));
    });
  } catch {
    // 애니메이션 없거나 취소된 경우 무시
  }
  // CSS transition 폴백 대기
  await page.waitForTimeout(ANIMATION_WAIT_MS);
}

async function main() {
  const slidePath = process.argv[2];
  const outputDir = process.argv[3] || `${tmpdir()}/showme-preload`;

  if (!slidePath) {
    console.error('사용법: node capture-slides.mjs <slide-html-path> [output-dir]');
    process.exit(1);
  }

  // 경로 해석: 절대 경로 또는 URL
  let pageUrl;
  if (slidePath.startsWith('http://') || slidePath.startsWith('https://')) {
    pageUrl = slidePath;
  } else {
    const absPath = resolve(slidePath);
    if (!existsSync(absPath)) {
      console.error(`파일을 찾을 수 없습니다: ${absPath}`);
      process.exit(1);
    }
    pageUrl = `file://${absPath}`;
  }

  // 출력 디렉토리 생성
  mkdirSync(outputDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT });

  try {
    await page.goto(pageUrl, { waitUntil: 'networkidle' });
    // 초기 로딩 대기
    await page.waitForTimeout(1000);

    // 슬라이드 수 계산
    const slideCount = await page.evaluate(() =>
      document.querySelectorAll('section.slide').length
    );

    if (slideCount === 0) {
      console.error('슬라이드를 찾을 수 없습니다 (section.slide 없음)');
      await browser.close();
      process.exit(1);
    }

    console.error(`[capture-slides] ${slideCount}개 슬라이드 감지`);

    // 각 슬라이드별 빌드 스텝 수 미리 파악
    const stepsPerSlide = await page.evaluate(() => {
      const slides = document.querySelectorAll('section.slide');
      return Array.from(slides).map(slide => {
        const steps = slide.querySelectorAll('[data-step]');
        const fragments = slide.querySelectorAll('.fragment');
        return Math.max(steps.length, fragments.length);
      });
    });

    // Home 키로 첫 슬라이드 이동
    await page.keyboard.press('Home');
    await waitForAnimations(page);

    const capturedPaths = [];

    for (let i = 0; i < slideCount; i++) {
      if (i > 0) {
        // 다음 슬라이드로 전환 (빌드 스텝이 아닌 슬라이드 전환)
        await page.keyboard.press('ArrowRight');
        await waitForAnimations(page);
      }

      // 빌드 스텝 모두 소진 (전체 표시 상태에서 캡처하기 위해)
      const steps = stepsPerSlide[i];
      for (let s = 0; s < steps; s++) {
        await page.keyboard.press('ArrowRight');
        await waitForAnimations(page);
      }

      // 캡처
      const filename = `slide-${i + 1}.png`;
      const filepath = resolve(outputDir, filename);
      await page.screenshot({ path: filepath });
      capturedPaths.push(filepath);

      console.error(`[capture-slides] ${i + 1}/${slideCount} 캡처 완료: ${filename}`);
    }

    // stdout에 JSON 배열 출력 (Claude가 파싱)
    console.log(JSON.stringify(capturedPaths));
  } catch (err) {
    console.error(`[capture-slides] 오류: ${err.message}`);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

main();
