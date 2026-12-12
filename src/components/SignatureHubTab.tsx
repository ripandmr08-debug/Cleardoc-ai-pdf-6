import React, { useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  Copy,
  Download,
  FileText,
  Move,
  PenLine,
  PenTool,
  Trash2,
} from 'lucide-react';
import {
  HistoryItem,
  PdfCreateSettings,
  ScannedPage,
  SignaturePlacement,
  SignaturePresetPosition,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import {
  convertLetterImageToPdfFile,
  createSingleSignaturePdf,
  getPdfPageCount,
  isLetterImageFile,
  isPdfFile,
  renderPdfSinglePagePreview,
  signExistingPdf,
} from '../utils/pdfToolkit';
import { generatePdfFromPages } from '../utils/pdfEngine';
import {
  copyTransparentPngDataUrl,
  downloadBlob,
  formatBytes,
  readClipboardImageDataUrl,
  sanitizeFilename,
} from '../utils/fileHelpers';
import { DEFAULT_SIGNATURE_PLACEMENT, resolveSignaturePlacement } from '../utils/signatureLayout';
import { SignatureModal } from './SignatureModal';
import { SignaturePlacementModal } from './SignaturePlacementModal';
import { PdfActionButtons } from './PdfActionButtons';

interface SignatureHubTabProps {
  t: TranslationDict;
  desktopMode?: boolean;
  scannedPages: ScannedPage[];
  pdfSettings: PdfCreateSettings;
  onSettingsChange: (patch: Partial<PdfCreateSettings>) => void;
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

export const SignatureHubTab: React.FC<SignatureHubTabProps> = ({
  t,
  desktopMode = false,
  scannedPages,
  pdfSettings,
  onSettingsChange,
  onRecordHistory,
  onSharePdfFile,
  onNotify,
}) => {
  const [modalInitialMode, setModalInitialMode] = useState<'draw' | 'upload' | null>(null);
  const [downloadingSoloPdf, setDownloadingSoloPdf] = useState(false);

  // Target external PDF or letter photo
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docPageCount, setDocPageCount] = useState(0);
  const [docPlacement, setDocPlacement] = useState<SignaturePlacement>({
    ...DEFAULT_SIGNATURE_PLACEMENT,
  });
  const [signedDocFile, setSignedDocFile] = useState<File | null>(null);
  const [signingDoc, setSigningDoc] = useState(false);

  const [placeTarget, setPlaceTarget] = useState<'doc' | 'scanned' | null>(null);
  const [buildingScannedPdf, setBuildingScannedPdf] = useState(false);

  const signatureDataUrl = pdfSettings.signatureDataUrl;
  const scannedPlacement = resolveSignaturePlacement(pdfSettings.signaturePlacement);

  const handleCopyPng = async () => {
    if (!signatureDataUrl) return;
    const outcome = await copyTransparentPngDataUrl(signatureDataUrl, 'ClearDoc_Signature.png');
    onNotify(outcome === 'copied' ? t.pdf.sigCopiedPng : t.pdf.sigCopiedFallback, 'success');
  };

  const handlePastePng = async () => {
    try {
      const dataUrl = await readClipboardImageDataUrl();
      if (!dataUrl) {
        onNotify(t.pdf.sigPasteEmpty, 'info');
        return;
      }
      onSettingsChange({ signatureDataUrl: dataUrl });
      setSignedDocFile(null);
      onNotify(t.pdf.sigPastedOk, 'success');
    } catch {
      onNotify(t.pdf.sigPasteEmpty, 'info');
    }
  };

  const handleDownloadSignaturePdf = async () => {
    if (!signatureDataUrl) return;
    setDownloadingSoloPdf(true);
    try {
      const blob = await createSingleSignaturePdf(signatureDataUrl);
      const filename = 'ClearDoc_Signature.pdf';
      downloadBlob(blob, filename);
      onRecordHistory(filename, blob.size, 1, 'scan', blob);
      onNotify(t.signatureHub.soloPdfDownloaded, 'success');
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
    } finally {
      setDownloadingSoloPdf(false);
    }
  };

  const handleSelectDocument = async (file?: File) => {
    if (!file) return;
    const isPdf = isPdfFile(file);
    const isImg = !isPdf && isLetterImageFile(file);
    if (!isPdf && !isImg) {
      onNotify(t.pdf.toolkit.invalidPdfOrLetter, 'error');
      return;
    }
    try {
      const targetPdf = isImg ? await convertLetterImageToPdfFile(file) : file;
      const count = isImg ? 1 : await getPdfPageCount(targetPdf);
      setDocFile(targetPdf);
      setDocPageCount(count);
      setDocPlacement((prev) => ({
        ...prev,
        pageNumber: Math.max(1, Math.min(count, prev.pageNumber)),
      }));
      setSignedDocFile(null);
      if (signatureDataUrl) {
        setPlaceTarget('doc');
      }
    } catch {
      onNotify(isImg ? t.toasts.invalidImageFile : t.toasts.pdfReadError, 'error');
    }
  };

  const buildSignedExternalPdf = async (): Promise<File | null> => {
    if (!docFile) {
      onNotify(t.toasts.selectPdfFirst, 'error');
      return null;
    }
    if (!signatureDataUrl) {
      onNotify(t.pdf.toolkit.needSignature, 'error');
      return null;
    }
    if (signedDocFile) return signedDocFile;
    setSigningDoc(true);
    try {
      const { blob, pageCount } = await signExistingPdf(docFile, signatureDataUrl, docPlacement);
      const base = sanitizeFilename(docFile.name, 'Document');
      const filename = `${base}_signed.pdf`;
      const out = new File([blob], filename, { type: 'application/pdf' });
      setSignedDocFile(out);
      onRecordHistory(filename, blob.size, pageCount, 'scan', out);
      return out;
    } catch {
      onNotify(t.toasts.pdfReadError, 'error');
      return null;
    } finally {
      setSigningDoc(false);
    }
  };

  const buildSignedScannedPdf = async (): Promise<File | null> => {
    if (scannedPages.length === 0 || !signatureDataUrl) return null;
    setBuildingScannedPdf(true);
    try {
      const { blob } = await generatePdfFromPages(scannedPages, pdfSettings, 1500);
      const filename = `${sanitizeFilename(pdfSettings.fileName, 'ClearDoc_Document')}_signed.pdf`;
      const out = new File([blob], filename, { type: 'application/pdf' });
      onRecordHistory(filename, blob.size, scannedPages.length, 'scan', out);
      return out;
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
      return null;
    } finally {
      setBuildingScannedPdf(false);
    }
  };

  const notifyAction = (outcome: 'downloaded' | 'shared' | 'fallback-downloaded') => {
    if (outcome === 'downloaded') onNotify(t.toasts.signedDone, 'success');
    else if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
    else onNotify(t.toasts.shareFallback, 'info');
  };

  const presets: Array<{ id: Exclude<SignaturePresetPosition, 'custom'>; label: string }> = [
    { id: 'bottom-left', label: t.pdf.sigPosBottomLeft },
    { id: 'bottom-center', label: t.pdf.sigPosBottomCenter },
    { id: 'bottom-right', label: t.pdf.sigPosBottomRight },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.signatureHub.title}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {t.signatureHub.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalInitialMode('upload')}
              className="min-h-[44px] px-4 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#5B21B6] transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>{t.signatureHub.scanPhotoBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setModalInitialMode('draw')}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <PenLine className="w-4 h-4" />
              <span>{t.pdf.signatureDrawTab}</span>
            </button>
          </div>
        </div>
      </section>

      <div className={desktopMode ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : 'grid grid-cols-1 gap-5 items-start'}>
        {/* Step 1: Transparent Signature Card */}
        <section className={`${desktopMode ? 'lg:col-span-5' : ''} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {t.signatureHub.stepOneTitle}
            </h2>
            {signatureDataUrl && (
              <button
                type="button"
                onClick={() => {
                  onSettingsChange({ signatureDataUrl: null });
                  setSignedDocFile(null);
                }}
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.pdf.removeSignature}</span>
              </button>
            )}
          </div>

          {signatureDataUrl ? (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-6 flex items-center justify-center min-h-[170px]">
                <img
                  src={signatureDataUrl}
                  alt={t.signatureHub.title}
                  className="max-h-36 max-w-full object-contain block"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleCopyPng()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors"
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>{t.pdf.sigCopyPng}</span>
              </button>

              <button
                type="button"
                disabled={downloadingSoloPdf}
                onClick={() => void handleDownloadSignaturePdf()}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {downloadingSoloPdf ? t.common.processing : t.signatureHub.downloadSoloPdf}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handlePastePng()}
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>{t.pdf.sigPasteButton}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-7 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {t.signatureHub.emptySigTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.signatureHub.emptySigHint}
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setModalInitialMode('upload')}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{t.signatureHub.scanPhotoBtn}</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModalInitialMode('draw')}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      <span>{t.pdf.signatureDrawTab}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePastePng()}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>{t.pdf.sigPasteButton}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Step 2: Place on Letter / PDF */}
        <section className={`${desktopMode ? 'lg:col-span-7' : ''} space-y-4`}>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {t.signatureHub.stepTwoTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {t.pdf.toolkit.signDesc}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="relative overflow-hidden flex-1 min-h-[48px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = '';
                    void handleSelectDocument(picked);
                  }}
                />
                <FileText className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {docFile
                    ? `${docFile.name} (${docPageCount} ${t.common.pages})`
                    : t.pdf.toolkit.selectPdfOrLetter}
                </span>
              </label>

              {docFile && signatureDataUrl && (
                <button
                  type="button"
                  onClick={() => setPlaceTarget('doc')}
                  className="min-h-[48px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors shrink-0"
                >
                  <Move className="w-4 h-4" />
                  <span>{t.signatureHub.adjustPosition}</span>
                </button>
              )}
            </div>

            {docFile && signatureDataUrl && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>{t.pdf.sigPositionLabel}</span>
                  {docPlacement.preset === 'custom' && (
                    <span className="font-semibold text-[#4C1D95] dark:text-amber-400">
                      {t.pdf.sigPosCustom}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {presets.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => {
                        setDocPlacement((prev) => ({ ...prev, preset: pos.id }));
                        setSignedDocFile(null);
                      }}
                      className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold border transition-colors ${
                        docPlacement.preset === pos.id
                          ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <label
                    htmlFor="hub-sig-size"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    {t.pdf.sigSizeLabel}
                  </label>
                  <input
                    id="hub-sig-size"
                    type="range"
                    min={10}
                    max={55}
                    step={1}
                    value={Math.round(docPlacement.widthRatio * 100)}
                    onChange={(e) => {
                      setDocPlacement((prev) => ({
                        ...prev,
                        widthRatio: Number(e.target.value) / 100,
                      }));
                      setSignedDocFile(null);
                    }}
                    className="flex-1 accent-[#4C1D95] cursor-pointer"
                  />
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#4C1D95] dark:text-amber-400 w-9 text-right">
                    {Math.round(docPlacement.widthRatio * 100)}%
                  </span>
                </div>
              </div>
            )}

            {signedDocFile && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                <span className="font-semibold truncate">{signedDocFile.name}</span>
                <span className="tabular-nums shrink-0">{formatBytes(signedDocFile.size)}</span>
              </div>
            )}

            <PdfActionButtons
              fullWidth
              busy={signingDoc}
              muted={!docFile || !signatureDataUrl}
              buildPdf={buildSignedExternalPdf}
              downloadLabel={signedDocFile ? t.pdf.downloadPdf : t.pdf.toolkit.signNow}
              shareLabel={t.pdf.sharePdf}
              onShareFile={onSharePdfFile}
              onResult={notifyAction}
            />
          </div>

          {/* Shortcut to sign currently scanned pages directly */}
          {scannedPages.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t.signatureHub.useScannedTitle} ({scannedPages.length}{' '}
                    {scannedPages.length === 1 ? t.common.page : t.common.pages})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.signatureHub.useScannedHint}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!signatureDataUrl}
                  onClick={() => setPlaceTarget('scanned')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6] disabled:opacity-40"
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>{t.signatureHub.adjustPosition}</span>
                </button>
              </div>
              {signatureDataUrl && (
                <PdfActionButtons
                  fullWidth
                  busy={buildingScannedPdf}
                  buildPdf={buildSignedScannedPdf}
                  downloadLabel={t.pdf.toolkit.signNow}
                  shareLabel={t.pdf.sharePdf}
                  onShareFile={onSharePdfFile}
                  onResult={notifyAction}
                />
              )}
            </div>
          )}
        </section>
      </div>

      {modalInitialMode && (
        <SignatureModal
          t={t}
          initialMode={modalInitialMode}
          onSave={(dataUrl) => {
            onSettingsChange({ signatureDataUrl: dataUrl });
            setSignedDocFile(null);
          }}
          onSaveAndPlace={
            docFile && docPageCount > 0
              ? (dataUrl) => {
                  onSettingsChange({ signatureDataUrl: dataUrl });
                  setSignedDocFile(null);
                  setPlaceTarget('doc');
                }
              : scannedPages.length > 0
              ? (dataUrl) => {
                  onSettingsChange({ signatureDataUrl: dataUrl });
                  setSignedDocFile(null);
                  setPlaceTarget('scanned');
                }
              : undefined
          }
          placeActionLabel={t.pdf.sigSaveAndPlace}
          onClose={() => setModalInitialMode(null)}
        />
      )}

      {placeTarget === 'doc' && signatureDataUrl && docFile && docPageCount > 0 && (
        <SignaturePlacementModal
          t={t}
          signatureDataUrl={signatureDataUrl}
          initialPlacement={docPlacement}
          totalPages={docPageCount}
          renderPdfPage={(pageNum) => renderPdfSinglePagePreview(docFile, pageNum)}
          onApply={(next) => {
            setDocPlacement(next);
            setSignedDocFile(null);
          }}
          onClose={() => setPlaceTarget(null)}
        />
      )}

      {placeTarget === 'scanned' && signatureDataUrl && scannedPages.length > 0 && (
        <SignaturePlacementModal
          t={t}
          signatureDataUrl={signatureDataUrl}
          initialPlacement={scannedPlacement}
          totalPages={scannedPages.length}
          scannedPages={scannedPages}
          pageSize={pdfSettings.pageSize}
          orientation={pdfSettings.orientation}
          margin={pdfSettings.margin}
          pageNumbers={pdfSettings.pageNumbers}
          onApply={(next) => onSettingsChange({ signaturePlacement: next })}
          onClose={() => setPlaceTarget(null)}
        />
      )}
    </div>
  );
};
