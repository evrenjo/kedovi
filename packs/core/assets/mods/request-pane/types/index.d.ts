export type Row = {
  no: number
  label: string
  agent: string
  status: string
  progress: number | null
  result: string
}

export type Ledger = { file: string; rows: Row[] }

declare module 'claude-code' {
  interface PluginState {
    'request-pane': { ledger: Shaped<Ledger> }
  }
}
