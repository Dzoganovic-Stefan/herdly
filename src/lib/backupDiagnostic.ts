// A plain-text report about one attempt to pick and read a backup file, so a
// failure on a real phone can be understood without guessing. No UI here.
//
// The report is written in English on purpose and is NOT part of the i18n
// files: it is not shown as a sentence to the family, it is a technical text
// that the user sends to the developer through the share sheet.

export type PickStage = 'read' | 'parse' | 'done';

export type PickDiagnostic = {
  // Where the attempt ended: 'read' = the file could not be read, 'parse' = it
  // was read but the checker crashed, 'done' = the checker returned an answer
  // (accepted or refused, see `problem`).
  stage: PickStage;
  error: { name: string; message: string } | null;
  problem: string | null;          // code of the refusal, or null when accepted
  app: string;                     // e.g. "1.0.0, schema 5"
  platform: string;                // e.g. "android 34"
  asset: { name: string; uri: string; mimeType: string | null; size: number | null };
  copy: { exists: boolean | null; size: number | null };  // the picked file as the app sees it
  reader: string[];                // which API did the reading and how each attempt ended
  textType: string | null;         // typeof what the reader returned
  charsRead: number | null;
  preview: string | null;          // first 100 characters read
  firstCharCodes: number[];        // char codes of the first 3 characters (65279 = byte order mark)
};

// Keeps the caught value instead of throwing it away. Anything can be thrown in
// JavaScript, so a value that is not an Error is described as well as possible.
export function describeError(e: unknown): { name: string; message: string } {
  if (e instanceof Error) return { name: e.name, message: e.message };
  try {
    return { name: typeof e, message: String(e) };
  } catch {
    return { name: typeof e, message: '(cannot be shown)' };
  }
}

// "content" for content://..., "file" for file://..., or "none" when there is no scheme.
export function uriScheme(uri: string): string {
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(uri);
  return m ? m[1].toLowerCase() : 'none';
}

export function diagnosticText(d: PickDiagnostic): string {
  const scheme = uriScheme(d.asset.uri);
  const lines = [
    'Herdly backup import report',
    `app: ${d.app}`,
    `platform: ${d.platform}`,
    `stage: ${d.stage}${d.stage === 'read' ? ' (the file could not be read)' : d.stage === 'parse' ? ' (read ok, the checker crashed)' : ' (read ok, checker answered)'}`,
    `error: ${d.error ? `${d.error.name}: ${d.error.message}` : '(none)'}`,
    `problem code: ${d.problem ?? '(none, file accepted)'}`,
    `asset name: ${d.asset.name}`,
    `asset uri: ${d.asset.uri}`,
    `uri scheme: ${scheme}${scheme === 'content' ? ' (content://)' : scheme === 'file' ? ' (file://)' : ''}`,
    `asset mimeType: ${d.asset.mimeType ?? '(none)'}`,
    `asset size: ${d.asset.size ?? '(none)'}`,
    `copy exists: ${d.copy.exists ?? '(unknown)'}`,
    `copy size: ${d.copy.size ?? '(unknown)'}`,
    `reader: ${d.reader.length ? d.reader.join('; ') : '(not reached)'}`,
    `reader returned: ${d.textType ?? '(nothing: it threw)'}`,
    `characters read: ${d.charsRead ?? '(none)'}`,
    `first 3 char codes: ${d.firstCharCodes.length ? d.firstCharCodes.join(', ') : '(none)'}`,
    `first 100 characters: ${d.preview === null ? '(none)' : JSON.stringify(d.preview)}`,
  ];
  return lines.join('\n');
}
