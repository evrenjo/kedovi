import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'request-pane',
  component: 'Pane',
  requestId: 'requests',
  props: {
    title: '요청작업',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const FILE = [
  '# 요청 목록',
  '',
  '| 번호 | 받은 때 | 요청 | 맡은 에이전트 | 상태 | 진행 | 결과 | 원문 |',
  '|---|---|---|---|---|---|---|---|',
  '| 1 | 12-10 09:00 | 보고 서버 합치기 | 메인 | 완료 | 100 | 배포함 | 원문 |',
  '| 2 | 12-11 10:00 | 요청작업 패널 만들기 | 메인 | 진행 | 40 · 12-11 10:05 |  |  |',
  '| 3 | 12-11 10:10 | 옛 표현 정리 | 메인 | 접수 |  |  |  |',
  '| 4 | 12-11 10:20 | 이거 되나 | 메인 | 물음 |  |  |  |',
  '| 5 | 12-11 10:30 | 색 바꿀까 | 메인 | 후보 |  |  |  |',
  '',
].join('\n')

test('패널이 열린 업무만 보여 주고 끝난 요청은 숨긴다', async ($, on) => {
  on('command.register', () => ({ value: { command: 'request-pane' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // 작업 폴더가 repo 로 옮겨 가도 목록 자리는 세션이 시작한 폴더 기준이다
  on('session.root', () => ({ value: '/ws' }))
  on('fs.list', (_, e) => ({
    value:
      e.path === '/ws/.agents/requests'
        ? [{ name: 'me.md', kind: 'file', size: FILE.length, mtimeMs: 1, isLink: false }]
        : [],
  }))
  on('fs.read', (_, e) => ({
    value: e.path === '/ws/.agents/requests/me.md' ? FILE : '',
  }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /열린 요청 \d/ }))?.text).toBe(
      '열린 요청 2건',
    )
    expect((await ui.find({ type: 'Text', text: /패널/ }))?.text).toBe(
      '▶ 2 요청작업 패널 만들기 40%',
    )
    expect(await ui.find({ type: 'Text', text: /합치기/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /되나/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /후보/ }))?.text).toBe(
      '업무로 정하지 않은 후보 1건',
    )
    await ui.unmount()
  }
})

test('요청 목록 파일이 없으면 안내만 보여 준다', async ($, on) => {
  on('state.get', () => ({ value: { value: undefined, version: 0 } }))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /아직/ }))?.text).toBe(
    '요청 목록이 아직 없습니다.',
  )
  await ui.unmount()
})
