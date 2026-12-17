// Strip ANSI escape sequences (CSI, OSC, and simple 2-byte escapes) so terminal logs remain clean and readable.
// Also normalizes standalone carriage returns (\r) used by apt/curl progress bars to newlines or latest segment.
const ANSI_PATTERN =
  // eslint-disable-next-line no-control-regex
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;

export function stripAnsi(input: string): string {
  if (!input) return '';
  return input.replace(ANSI_PATTERN, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}
