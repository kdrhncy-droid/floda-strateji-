export interface CrashContextSnapshot {
  appVersion: string;
  screenState?: string;
  gameMode?: string;
  tick?: number;
  activeTab?: string;
  playerNationId?: string;
  selectedTerritoryId?: string | null;
  activeWarModalId?: string | null;
  activeBattleOverviewTerritoryId?: string | null;
  showNewsDrawer?: boolean;
  showSystemModal?: boolean;
  showAnnualNewspaperModal?: boolean;
}

export type CrashSource = 'REACT_BOUNDARY' | 'WINDOW_ERROR' | 'UNHANDLED_REJECTION';

export interface CrashReport {
  code: string;
  source: CrashSource;
  timestampIso: string;
  message: string;
  stackLines: string[];
  componentStackLines?: string[];
  context: CrashContextSnapshot;
  userAgent?: string;
}

export const LAST_CRASH_STORAGE_KEY = 'floda_last_crash_report_v1';
const MAX_RECENT_ERRORS = 10;
const MAX_STACK_LINES = 6;
const MAX_MESSAGE_LEN = 320;

const recentReports: CrashReport[] = [];
let globalHandlersInstalled = false;
let contextProvider: (() => Partial<CrashContextSnapshot>) | null = null;
let fallbackVersion = 'unknown';

function truncateText(raw: string, maxLen: number): string {
  const clean = raw.trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function extractLines(raw: string | undefined, maxLines: number): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, maxLines)
    .map((line) => truncateText(line, 180));
}

export function extractErrorDetails(error: unknown): {
  message: string;
  stackLines: string[];
} {
  if (error instanceof Error) {
    return {
      message: truncateText(error.message || error.name || 'Error', MAX_MESSAGE_LEN),
      stackLines: extractLines(error.stack, MAX_STACK_LINES),
    };
  }
  if (typeof error === 'string') {
    return { message: truncateText(error || 'Bilinmeyen hata', MAX_MESSAGE_LEN), stackLines: [] };
  }
  try {
    return {
      message: truncateText(JSON.stringify(error) || 'Bilinmeyen hata', MAX_MESSAGE_LEN),
      stackLines: [],
    };
  } catch {
    return { message: 'Bilinmeyen çalışma zamanı hatası', stackLines: [] };
  }
}

export function generateCrashCode(
  source: CrashSource,
  message: string,
  timestampMs: number = Date.now()
): string {
  const prefix =
    source === 'REACT_BOUNDARY' ? 'UI' : source === 'UNHANDLED_REJECTION' ? 'PR' : 'JS';
  let hash = 2166136261;
  for (let i = 0; i < message.length; i++) {
    hash ^= message.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const timePart = (timestampMs % 46656).toString(36).toUpperCase().padStart(3, '0');
  const hashPart = (hash % 46656).toString(36).toUpperCase().padStart(3, '0');
  return `FL-${prefix}-${hashPart}-${timePart}`;
}

export function buildCrashReport(params: {
  source: CrashSource;
  error: unknown;
  componentStack?: string;
  context: CrashContextSnapshot;
  timestampMs?: number;
  userAgent?: string;
}): CrashReport {
  const ts = params.timestampMs ?? Date.now();
  const details = extractErrorDetails(params.error);
  const componentStackLines = extractLines(params.componentStack, MAX_STACK_LINES);
  return {
    code: generateCrashCode(params.source, details.message, ts),
    source: params.source,
    timestampIso: new Date(ts).toISOString(),
    message: details.message,
    stackLines: details.stackLines,
    ...(componentStackLines.length > 0 ? { componentStackLines } : {}),
    context: params.context,
    ...(params.userAgent ? { userAgent: truncateText(params.userAgent, 180) } : {}),
  };
}

export function formatCrashReportText(report: CrashReport): string {
  const ctx = report.context;
  const header = [
    `FLODA Hata Raporu [${report.code}]`,
    `Sürüm: ${ctx.appVersion} | Kaynak: ${report.source} | Tarih: ${report.timestampIso}`,
    `Durum: ekran=${ctx.screenState || '-'} mod=${ctx.gameMode || '-'} gun=${ctx.tick ?? '-'} sekme=${ctx.activeTab || '-'} ulke=${ctx.playerNationId || '-'}`,
  ];
  const selections = [
    ctx.selectedTerritoryId ? `eyalet=${ctx.selectedTerritoryId}` : '',
    ctx.activeWarModalId ? `savasModal=${ctx.activeWarModalId}` : '',
    ctx.activeBattleOverviewTerritoryId ? `muharebe=${ctx.activeBattleOverviewTerritoryId}` : '',
    ctx.showNewsDrawer ? 'haber=acik' : '',
    ctx.showSystemModal ? 'sistem=acik' : '',
    ctx.showAnnualNewspaperModal ? 'gazete=acik' : '',
  ].filter(Boolean);
  if (selections.length > 0) {
    header.push(`AcikSecim: ${selections.join(' ')}`);
  }
  header.push(`Hata: ${report.message}`);
  if (report.stackLines.length > 0) {
    header.push('Stack:');
    header.push(...report.stackLines.map((l) => `  ${l}`));
  }
  if (report.componentStackLines && report.componentStackLines.length > 0) {
    header.push('Bilesen:');
    header.push(...report.componentStackLines.map((l) => `  ${l}`));
  }
  if (report.userAgent) {
    header.push(`Cihaz: ${report.userAgent}`);
  }
  return header.join('\n');
}

export function isStorageQuotaError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object') {
    const errObj = error as { name?: unknown; code?: unknown; message?: unknown };
    const name = typeof errObj.name === 'string' ? errObj.name : '';
    const msg = typeof errObj.message === 'string' ? errObj.message : '';
    const code = typeof errObj.code === 'number' ? errObj.code : 0;
    if (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      code === 22 ||
      code === 1014
    ) {
      return true;
    }
    return /quota|storage.*full|exceeded/i.test(msg);
  }
  if (typeof error === 'string') {
    return /quota|storage.*full|exceeded/i.test(error);
  }
  return false;
}

export function recordCrashReport(report: CrashReport): void {
  recentReports.unshift(report);
  if (recentReports.length > MAX_RECENT_ERRORS) {
    recentReports.length = MAX_RECENT_ERRORS;
  }
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(LAST_CRASH_STORAGE_KEY, JSON.stringify(report));
    } catch {
      // Safari private browsing or full storage must never crash the handler itself
    }
  }
}

export function getRecentCrashReports(): readonly CrashReport[] {
  return recentReports;
}

export function loadLastCrashReport(): CrashReport | null {
  if (recentReports.length > 0) return recentReports[0];
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_CRASH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CrashReport>;
    if (!parsed || typeof parsed.code !== 'string' || typeof parsed.message !== 'string') {
      return null;
    }
    return parsed as CrashReport;
  } catch {
    return null;
  }
}

export function clearLastCrashReport(): void {
  recentReports.length = 0;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(LAST_CRASH_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function installGlobalCrashHandlers(params: {
  appVersion: string;
  getContext?: () => Partial<CrashContextSnapshot>;
}): void {
  fallbackVersion = params.appVersion;
  if (params.getContext) {
    contextProvider = params.getContext;
  }
  if (globalHandlersInstalled || typeof window === 'undefined') return;
  globalHandlersInstalled = true;

  const buildLiveContext = (): CrashContextSnapshot => {
    let extra: Partial<CrashContextSnapshot> = {};
    try {
      extra = contextProvider ? contextProvider() : {};
    } catch {
      extra = {};
    }
    return {
      appVersion: fallbackVersion,
      ...extra,
    };
  };

  window.addEventListener('error', (event) => {
    const err = event.error || event.message;
    if (!err) return;
    recordCrashReport(
      buildCrashReport({
        source: 'WINDOW_ERROR',
        error: err,
        context: buildLiveContext(),
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      })
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    recordCrashReport(
      buildCrashReport({
        source: 'UNHANDLED_REJECTION',
        error: event.reason,
        context: buildLiveContext(),
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      })
    );
  });
}
