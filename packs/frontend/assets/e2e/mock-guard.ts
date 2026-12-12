// 흉내 응답 누락 검사 (Playwright). kedovi e2e guard 가 넣은 파일이다. 프로젝트에 맞게 고쳐 쓴다.
//
// 시험이 흉내 내지 않은 API 호출이 하나라도 나가면 그 시험을 실패시킨다.
// 까닭: 흉내를 빠뜨린 호출은 실제 서버로 가거나 오류로 끝나는데, 화면은 빈 값으로 그려져 시험이 통과한다.
//
// 쓰는 법: 시험 파일에서 @playwright/test 대신 이 파일의 test · expect 를 가져온다.
//   import { test, expect } from './mock-guard';
// 동작: 시험마다 가장 먼저 API 주소 전체에 받침 route 를 건다. Playwright 는 나중에 건 route 를 먼저 쓰므로
//   시험 · 픽스처가 건 page.route · context.route 흉내가 먼저 답하고, 여기까지 내려온 호출만 「흉내 없음」 이다.
// 설정 (playwright.config 의 use 또는 test.use):
//   apiPattern     흉내 내야 하는 주소 (기본 __API_PATTERN__)
//   allowUnmocked  흉내 없이 실제로 보내도 되는 주소 목록 (문자열은 포함 여부, 정규식은 일치)
import { test as base, expect } from '@playwright/test';

type GuardOptions = { apiPattern: RegExp; allowUnmocked: Array<string | RegExp> };
type GuardFixtures = { mockGuard: void };

export const test = base.extend<GuardOptions & GuardFixtures>({
  apiPattern: [__API_PATTERN__, { option: true }],
  allowUnmocked: [[], { option: true }],
  mockGuard: [
    async ({ context, apiPattern, allowUnmocked }, use) => {
      const missed: string[] = [];
      await context.route(apiPattern, async (route) => {
        const request = route.request();
        const url = request.url();
        if (allowUnmocked.some((a) => (typeof a === 'string' ? url.includes(a) : a.test(url)))) return route.fallback();
        missed.push(`${request.method()} ${new URL(url).pathname}`);
        // 실제 서버로 보내지 않는다. 화면이 조용히 빈 값으로 그려지지 않게 오류로 답한다
        return route.fulfill({ status: 501, contentType: 'application/json', body: JSON.stringify({ error: 'unmocked request' }) });
      });
      await use();
      if (missed.length) {
        const list = [...new Set(missed)];
        throw new Error(`흉내 내지 않은 API 호출 ${list.length}개:\n  ${list.join('\n  ')}\n이 시험에서 page.route 로 응답을 정하거나, 실제로 보내도 되는 주소면 allowUnmocked 에 넣는다`);
      }
    },
    { auto: true },
  ],
});

export { expect };
