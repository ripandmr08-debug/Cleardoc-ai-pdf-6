import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crop,
  FileText,
  FileType,
  Info,
  Mic,
  Monitor,
  Moon,
  PenTool,
  Settings,
  Share2,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  AiToolTab,
  AppLanguage,
  ChatTurn,
  HistoryItem,
  MainTab,
  PdfCreateSettings,
  PdfSubTab,
  ScannedPage,
  SettingsSection,
  ToastMessage,
} from './types';
import { translations } from './i18n/translations';
import {
  clearAllLocalUserData,
  clearHistoryStorage,
  copyTextToClipboard,
  loadHistory,
  sanitizeFilename,
  saveHistory,
} from './utils/fileHelpers';
import {
  clearLibraryPdfs,
  pruneLibraryPdfs,
  saveLibraryPdf,
} from './utils/pdfLibraryStore';
import { attemptNativePdfShare, normalizePdfFile } from './utils/pdfShare';
import {
  APK_SHARE_TEXT,
  APK_SHARE_TITLE,
  getApkDownloadUrl,
  shareApkLink,
} from './utils/apkShare';
import { generatePdfFromPages } from './utils/pdfEngine';
import { DEFAULT_SIGNATURE_PLACEMENT } from './utils/signatureLayout';
import {
  getWorkspaceLayoutClasses,
  loadDesktopMode,
  saveDesktopMode,
} from './utils/viewMode';
import { SmartScanTab } from './components/SmartScanTab';
import { PdfToTextTab } from './components/PdfToTextTab';
import { SignatureHubTab } from './components/SignatureHubTab';
import { PdfStudioTab } from './components/PdfStudioTab';
import { AiSuperStudioTab } from './components/AiSuperStudioTab';
import { VoiceHistoryTab } from './components/VoiceHistoryTab';
import { SettingsTab } from './components/SettingsTab';
import { ExportActionMenu, ExportOutcome } from './components/ExportActionMenu';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls';
import { SharePdfFallbackModal } from './components/SharePdfFallbackModal';
import { EditPdfSourceModal } from './components/EditPdfSourceModal';
import { PdfEditorModal } from './components/PdfEditorModal';

const LANG_KEY = 'cleardoc_lang_v1';
const THEME_KEY = 'cleardoc_theme_v1';

const LANGUAGES: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'hi', label: 'हिन्दी' },
];

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'bn' || saved === 'hi' || saved === 'en' ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  const [desktopMode, setDesktopMode] = useState<boolean>(() => loadDesktopMode());

  const [activeTab, setActiveTab] = useState<MainTab>('scan');
  const lastTabRef = useRef<Exclude<MainTab, 'settings'>>('scan');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('legal');
  const [dataResetKey, setDataResetKey] = useState(0);
  const [pdfSubTab, setPdfSubTab] = useState<PdfSubTab>('create');
  const [aiTool, setAiTool] = useState<AiToolTab>('ocr');

  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const [pdfSettings, setPdfSettings] = useState<PdfCreateSettings>({
    fileName: `ClearDoc_${new Date().toISOString().slice(0, 10)}`,
    pageSize: 'a4',
    orientation: 'portrait',
    margin: 'small',
    pageNumbers: false,
    targetKb: 'original',
    password: '',
    stamp: 'none',
    watermark: '',
    signatureDataUrl: null,
    signaturePlacement: { ...DEFAULT_SIGNATURE_PLACEMENT },
    qrText: '',
    qrDataUrl: null,
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [shareFallbackFile, setShareFallbackFile] = useState<File | null>(null);
  const [apkCopied, setApkCopied] = useState(false);
  const [showEditPdfPicker, setShowEditPdfPicker] = useState(false);
  const [editingPdfFile, setEditingPdfFile] = useState<File | null>(null);

  const handleOpenEditPdfPicker = useCallback(() => {
    setShowEditPdfPicker(true);
  }, []);

  const handleOpenPdfInEditor = useCallback((file: File) => {
    setShowEditPdfPicker(false);
    setEditingPdfFile(file);
  }, []);

  const t = translations[lang];

  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const apkCopiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage quota/security errors in restricted browsing modes
    }
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota/security errors in restricted browsing modes
    }
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    saveDesktopMode(desktopMode);
  }, [desktopMode]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      if (apkCopiedTimerRef.current !== null) {
        window.clearTimeout(apkCopiedTimerRef.current);
      }
    };
  }, []);

  // Warn users before accidentally losing unsaved scanned pages
  useEffect(() => {
    if (pages.length === 0 || !hasUnsaved) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = t.unsavedWarning;
      return t.unsavedWarning;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pages.length, hasUnsaved, t.unsavedWarning]);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    const timerId = window.setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
    toastTimersRef.current.set(id, timerId);
  }, []);

  const dismissToast = (id: string) => {
    const timerId = toastTimersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  const recordHistory = useCallback(
    (
      name: string,
      sizeBytes: number,
      pageCount: number,
      source: HistoryItem['source'],
      pdfBlob?: Blob
    ) => {
      const entry: HistoryItem = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        sizeBytes,
        pages: pageCount,
        createdAt: new Date().toISOString(),
        source,
      };
      if (pdfBlob) {
        void saveLibraryPdf(entry.id, pdfBlob);
      }
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        saveHistory(next);
        void pruneLibraryPdfs(next.map((item) => item.id));
        return next;
      });
    },
    []
  );

  const handleSharePdfFile = useCallback(
    async (file: File): Promise<'shared' | 'cancelled' | 'fallback'> => {
      const normalized = normalizePdfFile(file);
      const outcome = await attemptNativePdfShare(normalized, normalized.name);
      if (outcome === 'shared') {
        notify(t.toasts.pdfShared, 'success');
        return 'shared';
      }
      if (outcome === 'cancelled') {
        return 'cancelled';
      }
      setShareFallbackFile(normalized);
      return 'fallback';
    },
    [notify, t.toasts.pdfShared]
  );

  const handleShareApk = useCallback(async () => {
    const apkUrl = getApkDownloadUrl(
      (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
        ?.VITE_APK_DOWNLOAD_URL
    );
    const outcome = await shareApkLink({
      url: apkUrl,
      title: APK_SHARE_TITLE,
      text: APK_SHARE_TEXT,
      copyFn: copyTextToClipboard,
    });
    if (outcome === 'shared') {
      notify(t.shareApk.sharedToast, 'success');
    } else if (outcome === 'copied') {
      setApkCopied(true);
      if (apkCopiedTimerRef.current !== null) {
        window.clearTimeout(apkCopiedTimerRef.current);
      }
      apkCopiedTimerRef.current = window.setTimeout(() => {
        apkCopiedTimerRef.current = null;
        setApkCopied(false);
      }, 2000);
      notify(t.shareApk.copiedToast, 'success');
    } else if (outcome === 'copy-failed') {
      notify(t.shareApk.copyFailedToast, 'error');
    }
  }, [notify, t.shareApk.copiedToast, t.shareApk.copyFailedToast, t.shareApk.sharedToast]);

  const handleClearHistory = () => {
    setHistory([]);
    clearHistoryStorage();
    void clearLibraryPdfs();
    notify(t.toasts.historyCleared, 'info');
  };

  const openSettings = (section: SettingsSection = 'legal') => {
    if (activeTab !== 'settings') {
      lastTabRef.current = activeTab;
    }
    setSettingsSection(section);
    setActiveTab('settings');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClearLocalData = () => {
    clearAllLocalUserData();
    void clearLibraryPdfs();
    setHistory([]);
    setPages([]);
    setSelectedPageId(null);
    setHasUnsaved(false);
    setChatTurns([]);
    setPdfSettings((prev) => ({
      ...prev,
      fileName: `ClearDoc_${new Date().toISOString().slice(0, 10)}`,
      password: '',
      stamp: 'none',
      watermark: '',
      signatureDataUrl: null,
      signaturePlacement: { ...DEFAULT_SIGNATURE_PLACEMENT },
      qrText: '',
      qrDataUrl: null,
    }));
    setDataResetKey((k) => k + 1);
    notify(t.toasts.localDataCleared, 'success');
  };

  const handleAddPages = (newPages: ScannedPage[]) => {
    if (newPages.length === 0) return;
    setPages((prev) => [...prev, ...newPages]);
    setSelectedPageId(newPages[newPages.length - 1].id);
    setHasUnsaved(true);
  };

  const handleUpdatePage = useCallback((id: string, patch: Partial<ScannedPage>) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (Object.keys(patch).some((k) => k !== 'processedUrl')) {
      setHasUnsaved(true);
    }
  }, []);

  const handleDeletePage = (id: string) => {
    const next = pages.filter((p) => p.id !== id);
    setPages(next);
    if (selectedPageId === id) {
      setSelectedPageId(next[0]?.id ?? null);
    }
    if (next.length === 0) {
      setHasUnsaved(false);
    }
  };

  const handleMovePage = (id: string, dir: -1 | 1) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
    setHasUnsaved(true);
  };

  const buildQuickPdfFile = useCallback(async (): Promise<File> => {
    const { blob } = await generatePdfFromPages(pages, pdfSettings, 1500);
    const filename = `${sanitizeFilename(pdfSettings.fileName, 'ClearDoc_Document')}.pdf`;
    return new File([blob], filename, { type: 'application/pdf' });
  }, [pages, pdfSettings]);

  const handleQuickExportComplete = useCallback(
    (outcome: ExportOutcome, file: File) => {
      if (outcome === 'downloaded') notify(t.toasts.pdfDownloaded, 'success');
      else if (outcome === 'shared') notify(t.toasts.pdfShared, 'success');
      else if (outcome === 'whatsapp-fallback') notify(t.toasts.shareFallback, 'info');
      recordHistory(file.name, file.size, pages.length, 'scan', file);
      setHasUnsaved(false);
    },
    [notify, pages.length, recordHistory, t.toasts.pdfDownloaded, t.toasts.pdfShared, t.toasts.shareFallback]
  );

  const showQuickExportBar = pages.length > 0 && (activeTab === 'scan' || (activeTab === 'pdf' && pdfSubTab === 'create'));

  const navItems: Array<{
    id: MainTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'scan', label: t.tabs.scan, shortLabel: t.tabs.scanShort, icon: Crop },
    { id: 'pdf2text', label: t.tabs.pdf2text, shortLabel: t.tabs.pdf2textShort, icon: FileType },
    { id: 'signature', label: t.tabs.signature, shortLabel: t.tabs.signatureShort, icon: PenTool },
    { id: 'pdf', label: t.tabs.pdf, shortLabel: t.tabs.pdfShort, icon: FileText },
    { id: 'ai', label: t.tabs.ai, shortLabel: t.tabs.aiShort, icon: Sparkles },
    { id: 'voice', label: t.tabs.voice, shortLabel: t.tabs.voiceShort, icon: Mic },
  ];

  const layout = getWorkspaceLayoutClasses(desktopMode);

  const handleToggleDesktopMode = () => {
    setDesktopMode((prev) => {
      const next = !prev;
      notify(
        next ? t.viewMode.desktopEnabledToast : t.viewMode.mobileEnabledToast,
        'info'
      );
      return next;
    });
  };

  return (
    <div
      data-view-mode={desktopMode ? 'desktop' : 'mobile'}
      className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100"
    >
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 h-12 md:h-14 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto h-full px-2.5 sm:px-5 lg:px-6 flex items-center justify-between gap-2 lg:gap-4">
          {/* Brand Zone */}
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] rounded-lg"
          >
            <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" aria-hidden="true">
              <rect width="36" height="36" rx="9" fill="#4C1D95" />
              <path
                d="M9 13V10.2C9 9.54 9.54 9 10.2 9H13M23 9H25.8C26.46 9 27 9.54 27 10.2V13M27 23V25.8C27 26.46 26.46 27 25.8 27H23M13 27H10.2C9.54 27 9 26.46 9 25.8V23"
                stroke="#F59E0B"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <rect x="12.5" y="11.5" width="11" height="13" rx="1.6" fill="#FFFFFF" />
              <rect x="14.6" y="14.5" width="6.8" height="1.3" rx="0.65" fill="#4C1D95" />
              <rect x="14.6" y="17.3" width="5.4" height="1.2" rx="0.6" fill="#64748B" />
              <rect x="14.6" y="20.1" width="4" height="1.2" rx="0.6" fill="#F59E0B" />
            </svg>
            <span className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              <span className="xl:hidden">{t.appShort}</span>
              <span className="hidden xl:inline">{t.appName}</span>
            </span>
          </button>

          {/* Desktop Primary Navigation */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-2.5 lg:gap-3.5 xl:gap-4 h-full overflow-x-auto"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative h-full inline-flex items-center gap-1.5 text-xs xl:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#4C1D95] dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'scan' && pages.length > 0 && (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      ({pages.length})
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#4C1D95] dark:bg-amber-400 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: EN | বাংলা | हिन्दी + Desktop Mode + Theme + Settings + Install */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`px-1.5 sm:px-2.5 py-1 min-h-[30px] sm:min-h-[32px] rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    lang === l.code
                      ? 'bg-[#4C1D95] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleDesktopMode}
              aria-pressed={desktopMode}
              title={desktopMode ? t.viewMode.switchToMobile : t.viewMode.switchToDesktop}
              aria-label={t.viewMode.desktopLabel}
              className={`h-9 px-2 sm:px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] dark:focus-visible:ring-amber-400 ${
                desktopMode
                  ? 'bg-[#4C1D95] border-[#4C1D95] text-white dark:bg-amber-400 dark:border-amber-400 dark:text-slate-950 shadow-xs ring-2 ring-[#4C1D95]/20 dark:ring-amber-400/25'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-[#4C1D95]/45 dark:hover:border-amber-400/45'
              }`}
            >
              <Monitor className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline md:hidden xl:inline text-xs font-semibold">
                {t.viewMode.desktopShort}
              </span>
              {desktopMode && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-amber-300 dark:bg-slate-950 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              title={t.theme.toggleTooltip}
              aria-label={dark ? t.theme.light : t.theme.dark}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() =>
                activeTab === 'settings' ? setActiveTab(lastTabRef.current) : openSettings('legal')
              }
              title={t.settings.title}
              aria-label={t.settings.title}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-[#4C1D95] border-[#4C1D95] text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <PWAInstallButton t={t} />

            <button
              type="button"
              onClick={handleShareApk}
              title={t.shareApk.tooltip}
              aria-label={t.shareApk.label}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all duration-150 active:scale-90 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] dark:focus-visible:ring-amber-400 ${
                apkCopied
                  ? 'border-emerald-600/60 bg-emerald-600 text-white shadow-xs'
                  : 'border-[#4C1D95]/30 bg-[#4C1D95]/10 text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white dark:border-amber-400/35 dark:bg-amber-400/12 dark:text-amber-300 dark:hover:bg-amber-400 dark:hover:text-slate-950'
              }`}
            >
              {apkCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full ${layout.mainContainer} py-5 sm:py-7 transition-[max-width] duration-200 ${
          showQuickExportBar ? 'pb-40 md:pb-24' : 'pb-24 md:pb-10'
        }`}
      >
        {activeTab === 'scan' && (
          <SmartScanTab
            key={`scan-${dataResetKey}`}
            t={t}
            lang={lang}
            desktopMode={desktopMode}
            pages={pages}
            selectedPageId={selectedPageId}
            onSelectPage={setSelectedPageId}
            onAddPages={handleAddPages}
            onUpdatePage={handleUpdatePage}
            onReplaceAllPages={setPages}
            onDeletePage={handleDeletePage}
            onMovePage={handleMovePage}
            onGoToPdfToText={() => setActiveTab('pdf2text')}
            onGoToSignature={() => setActiveTab('signature')}
            onGoToPdfCreate={(presetUnder200) => {
              if (presetUnder200) {
                setPdfSettings((prev) => ({ ...prev, targetKb: '200' }));
              }
              setPdfSubTab('create');
              setActiveTab('pdf');
            }}
            onGoToPdfToolkit={() => {
              setPdfSubTab('toolkit');
              setActiveTab('pdf');
            }}
            onGoToAiOcr={() => {
              setAiTool('ocr');
              setActiveTab('ai');
            }}
            onGoToVoice={() => setActiveTab('voice')}
            onOpenEditPdf={handleOpenEditPdfPicker}
            onRecordHistory={recordHistory}
            onSharePdfFile={handleSharePdfFile}
            onNotify={notify}
          />
        )}

        {activeTab === 'pdf2text' && (
          <PdfToTextTab
            key={`pdf2text-${dataResetKey}`}
            t={t}
            lang={lang}
            onRecordHistory={recordHistory}
            onNotify={notify}
          />
        )}

        {activeTab === 'signature' && (
          <SignatureHubTab
            key={`signature-${dataResetKey}`}
            t={t}
            desktopMode={desktopMode}
            scannedPages={pages}
            pdfSettings={pdfSettings}
            onSettingsChange={(patch) => setPdfSettings((prev) => ({ ...prev, ...patch }))}
            onRecordHistory={recordHistory}
            onSharePdfFile={handleSharePdfFile}
            onNotify={notify}
          />
        )}

        {activeTab === 'pdf' && (
          <PdfStudioTab
            key={`pdf-${dataResetKey}`}
            t={t}
            lang={lang}
            desktopMode={desktopMode}
            subTab={pdfSubTab}
            onSubTabChange={setPdfSubTab}
            pages={pages}
            settings={pdfSettings}
            onSettingsChange={(patch) => setPdfSettings((prev) => ({ ...prev, ...patch }))}
            onGoToScan={() => setActiveTab('scan')}
            onGoToSignature={() => setActiveTab('signature')}
            onOpenEditPdf={handleOpenEditPdfPicker}
            onRecordHistory={recordHistory}
            onSharePdfFile={handleSharePdfFile}
            onMarkSaved={() => setHasUnsaved(false)}
            onNotify={notify}
          />
        )}

        {activeTab === 'ai' && (
          <AiSuperStudioTab
            key={`ai-${dataResetKey}`}
            t={t}
            lang={lang}
            desktopMode={desktopMode}
            activeTool={aiTool}
            onToolChange={setAiTool}
            pages={pages}
            selectedPageId={selectedPageId}
            onSelectPage={setSelectedPageId}
            chatTurns={chatTurns}
            onChatTurnsChange={setChatTurns}
            onRecordHistory={recordHistory}
            onSharePdfFile={handleSharePdfFile}
            onNotify={notify}
          />
        )}

        {activeTab === 'voice' && (
          <VoiceHistoryTab
            key={`voice-${dataResetKey}`}
            t={t}
            lang={lang}
            desktopMode={desktopMode}
            history={history}
            onRecordHistory={recordHistory}
            onSharePdfFile={handleSharePdfFile}
            onEditLibraryPdf={handleOpenPdfInEditor}
            onClearHistory={handleClearHistory}
            onNotify={notify}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            t={t}
            lang={lang}
            onLangChange={setLang}
            dark={dark}
            onDarkChange={setDark}
            desktopMode={desktopMode}
            initialSection={settingsSection}
            historyCount={history.length}
            scannedPageCount={pages.length}
            hasSignature={Boolean(pdfSettings.signatureDataUrl)}
            onClearLocalData={handleClearLocalData}
            onBack={() => setActiveTab(lastTabRef.current)}
          />
        )}
      </main>

      {/* Minimal Quiet Footer (Desktop) */}
      <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800/80 py-4">
        <div className={`${layout.footerContainer} flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400`}>
          <span>{t.appName}</span>
          <div className="flex items-center gap-4">
            <span>{t.common.privacyNote}</span>
            <button
              type="button"
              onClick={() => openSettings('permissions')}
              className="hover:text-[#4C1D95] dark:hover:text-amber-400 transition-colors font-medium"
            >
              {t.settings.sections.permissions}
            </button>
            <button
              type="button"
              onClick={() => openSettings('legal')}
              className="hover:text-[#4C1D95] dark:hover:text-amber-400 transition-colors font-medium"
            >
              {t.settings.footerLink}
            </button>
          </div>
        </div>
      </footer>

      {/* Sticky Bottom Unified Export Bar */}
      {showQuickExportBar && (
        <div className="fixed bottom-[calc(58px+env(safe-area-inset-bottom))] md:bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]">
          <div className={`${layout.quickExportContainer} py-2.5 flex items-center justify-between gap-3`}>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {sanitizeFilename(pdfSettings.fileName, 'ClearDoc_Document')}.pdf
              </div>
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pages.length} {pages.length === 1 ? t.common.page : t.common.pages}
              </div>
            </div>
            <ExportActionMenu
              label={t.pdf.exportPdf}
              labels={t.pdf.exportMenu}
              getPdfFile={buildQuickPdfFile}
              onComplete={handleQuickExportComplete}
              onError={() => notify(t.toasts.pdfGenerateError, 'error')}
            />
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom 4-Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-6 h-[58px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
                  active
                    ? 'text-[#4C1D95] dark:text-amber-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[9.5px] leading-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
                {active && (
                  <span className="absolute top-0 inset-x-2 h-0.5 rounded-b-full bg-[#4C1D95] dark:bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className={`fixed ${
            showQuickExportBar
              ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom))] md:bottom-20'
              : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6'
          } right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none`}
        >
          {toasts.map((toast) => {
            const Icon =
              toast.type === 'success'
                ? CheckCircle2
                : toast.type === 'error'
                ? AlertCircle
                : Info;
            const tone =
              toast.type === 'success'
                ? 'bg-emerald-700 text-white'
                : toast.type === 'error'
                ? 'bg-rose-700 text-white'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950';
            return (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium shadow-lg ${tone}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="leading-snug">{toast.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="p-1 rounded-lg opacity-80 hover:opacity-100 shrink-0"
                  aria-label={t.common.close}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {shareFallbackFile && (
        <SharePdfFallbackModal
          t={t}
          file={shareFallbackFile}
          onNotify={notify}
          onClose={() => setShareFallbackFile(null)}
        />
      )}

      {showEditPdfPicker && (
        <EditPdfSourceModal
          t={t}
          lang={lang}
          history={history}
          onSelectFile={handleOpenPdfInEditor}
          onNotify={notify}
          onClose={() => setShowEditPdfPicker(false)}
        />
      )}

      {editingPdfFile && (
        <PdfEditorModal
          t={t}
          lang={lang}
          initialFile={editingPdfFile}
          history={history}
          onRecordHistory={recordHistory}
          onNotify={notify}
          onClose={() => setEditingPdfFile(null)}
        />
      )}

      <OfflineBanner t={t} />
    </div>
  );
}
