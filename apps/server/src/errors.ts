import { ERROR_STATUS, type ErrorCode } from '@bhed/contracts'

/** The only error type that reaches a client with a specific reason. Everything else becomes `generic`. */
export class Problem extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly params: Readonly<Record<string, string | number>>
  constructor(code: ErrorCode, params: Readonly<Record<string, string | number>> = {}) {
    super(code)
    this.code = code
    this.params = params
    this.status = ERROR_STATUS[code]
  }
}
