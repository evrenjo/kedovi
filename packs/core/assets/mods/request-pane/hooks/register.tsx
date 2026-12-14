import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Ledger, Row } from '../types'

const PANE = 'requests'
const TITLE = '요청작업'
const COMMAND = 'request-pane'
// kedovi 이 이 PC 에만 두는 요청 목록 (커밋하지 않는다). 계정마다 파일 하나.
const DIR = '.agents/requests'
const CLOSED = ['완료', '취소', '답함', '합침']
const MARK: Record<string, string> = {
  진행: '▶',
  접수: '·',
  후보: '○',
  보류: '‖',
  물음: '?',
}
const EMPTY: Ledger = { file: '', rows: [] }

const ledger = atom({ plugin: 'request-pane', key: 'ledger' } as const, EMPTY, {
  shape: 'ledger-1',
})

// 채팅 끝에 붙는 요청 표와 같은 규칙: 열린 업무만 (끝난 것 · 물음 · 후보는 뺀다)
const isCand = (row: Row) => row.status === '후보'
const isOpen = (row: Row) =>
  !CLOSED.includes(row.status) && row.status !== '물음' && !isCand(row)

/** 요청 목록 md 의 표 → 행. packs/core/lib/requests.js 의 read 와 같은 규칙 */
export function parse(text: string): Row[] {
  const rows: Row[] = []

  for (const line of text.split('\n')) {
    const found = /^\|\s*(\d+)\s*\|(.*)\|\s*$/.exec(line)

    if (!found) {
      continue
    }

    const cells = (found[2] ?? '').split('|').map(cell => cell.trim())
    const hasProgress = cells.length >= 6
    const percent = hasProgress ? /^(\d{1,3})/.exec(cells[4] ?? '') : null

    rows.push({
      no: Number(found[1]),
      label: cells[1] ?? '',
      agent: cells[2] ?? '',
      status: cells[3] || '접수',
      progress: percent ? Math.min(100, Number(percent[1])) : null,
      result: (hasProgress ? cells[5] : cells[4]) ?? '',
    })
  }

  return rows.sort((a, b) => a.no - b.no)
}

// 한글 · 한자 · 전각은 두 칸
const widthOf = (char: string) => ((char.codePointAt(0) ?? 0) >= 0x1100 ? 2 : 1)

function fit(text: string, columns: number): string {
  let used = 0
  let out = ''

  for (const char of text) {
    const width = widthOf(char)

    if (used + width > columns - 1) {
      return `${out}…`
    }

    used += width
    out += char
  }

  return out
}

// 파일이 그대로면 다시 읽지 않는다 (다시 그리기도 없다)
let seen = ''


// 목록 자리는 세션이 시작한 폴더(워크스페이스) 기준으로 한 번 정한다.
// 상대 경로는 「지금 작업 폴더」 기준이라, 에이전트가 셸에서 repo 로 cd 하면 목록이 없는 것으로 보인다.
let base = ''

async function dirOf($: EngineInterface): Promise<string> {
  if (base === '') {
    try {
      base = `${(await $.session.root()).replace(/\/+$/, '')}/${DIR}`
    } catch {
      return DIR
    }
  }

  return base
}

async function refresh($: EngineInterface): Promise<void> {
  const dir = await dirOf($)
  let entries: { name: string; kind: string; size: number; mtimeMs: number }[] = []

  try {
    entries = await $.fs.list(dir)
  } catch {
    // 잠깐 못 읽은 것일 수 있다. 이미 보여 주던 목록은 지우지 않는다.
    if (seen !== '' && seen !== 'none') {
      return
    }

    entries = []
  }

  const newest = entries
    .filter(entry => entry.kind === 'file' && entry.name.endsWith('.md'))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)[0]
  const stamp = newest ? `${newest.name}:${newest.mtimeMs}:${newest.size}` : 'none'

  if (stamp === seen) {
    return
  }

  let next: Ledger = EMPTY

  if (newest) {
    try {
      const text: string = await $.fs.read(`${dir}/${newest.name}`)
      next = { file: newest.name, rows: parse(text) }
    } catch {
      return
    }
  }

  seen = stamp
  await update($, ledger, () => next)

  const open = next.rows.filter(isOpen).length
  $.ui.status(open > 0 ? `요청 ${open}건 열림` : undefined)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: '요청작업 목록을 채팅 옆 패널로 연다',
    })
    await refresh($)
    $.clock.every(2000, () => refresh($))
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: COMMAND }, async $ => {
    await refresh($)
    const opened = await $.ui.open({ id: PANE, title: TITLE })

    return {
      text: opened.isPlaced
        ? '요청작업 패널을 열었습니다.'
        : '이 화면에서는 패널을 놓을 수 없습니다.',
    }
  })

  on('turn.complete', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { file, rows } = await read($, ledger)
    const columns = Math.max(16, e.props.bodyColumns ?? 40)
    const room = Math.max(3, (e.viewport?.rows ?? 24) - 5)

    if (file === '') {
      return (
        <Box flexDirection="column">
          <Text dimColor>요청 목록이 아직 없습니다.</Text>
          <Text dimColor>{DIR}/ 에 생기면 여기에 보입니다.</Text>
        </Box>
      )
    }

    const open = rows.filter(isOpen).reverse()
    const candidates = rows.filter(isCand).length
    const shown = open.slice(0, room)
    const hidden = open.length - shown.length

    return (
      <Box flexDirection="column">
        <Text bold>열린 요청 {open.length}건</Text>
        {open.length === 0 && <Text dimColor>열린 요청이 없습니다.</Text>}
        {shown.map(row => {
          const mark = MARK[row.status] ?? '·'
          const tail = row.progress !== null ? ` ${row.progress}%` : ''
          const head = `${mark} ${row.no} `
          const label = fit(row.label, columns - head.length - tail.length)

          return (
            <Text>
              {head}
              {label}
              {tail}
            </Text>
          )
        })}
        {hidden > 0 && <Text dimColor>앞선 열린 요청 {hidden}건</Text>}
        {candidates > 0 && (
          <Text dimColor>업무로 정하지 않은 후보 {candidates}건</Text>
        )}
      </Box>
    )
  })
}
