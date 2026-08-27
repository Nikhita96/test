/**
 * Structured single-line JSON logging. Deliberately dependency-free: the
 * shape is what matters (a log shipper can parse it), not the library. Swap
 * in pino when volume justifies it.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const configuredLevel = (process.env['LOG_LEVEL'] as LogLevel) ?? 'info';
const threshold = LEVEL_ORDER[configuredLevel] ?? LEVEL_ORDER.info;

export interface LogFields {
  [key: string]: unknown;
}

function emit(level: LogLevel, message: string, fields: LogFields = {}): void {
  if (LEVEL_ORDER[level] < threshold) return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...fields,
  });
  if (level === 'error' || level === 'warn') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
  /** Returns a logger that stamps `bound` onto every line (e.g. a requestId). */
  child(bound: LogFields): Logger;
}

export function createLogger(bound: LogFields = {}): Logger {
  return {
    debug: (m, f) => emit('debug', m, { ...bound, ...f }),
    info: (m, f) => emit('info', m, { ...bound, ...f }),
    warn: (m, f) => emit('warn', m, { ...bound, ...f }),
    error: (m, f) => emit('error', m, { ...bound, ...f }),
    child: (extra) => createLogger({ ...bound, ...extra }),
  };
}

export const logger = createLogger({ service: 'go-links' });
