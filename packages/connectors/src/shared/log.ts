/** Where a connector writes diagnostics. The host decides what each level does. */
export interface LogSink {
  debug: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
}
