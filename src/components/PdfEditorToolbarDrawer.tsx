import React from 'react';
import {
  Ban,
  Bold,
  Eraser,
  FileText,
  Loader2,
  Minus,
  Palette,
  Plus,
  SquareDashed,
  TextCursorInput,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { formatBytes } from '../utils/fileHelpers';
import {
  clampFontSize,
  EditTextSubMode,
  FONT_SIZE_PRESETS,
  PdfEditorTool,
  stepFontSize,
  TextAnnotation,
  TextFontStyle,
  TextFontWeight,
} from '../utils/pdfEditorModel';

export const COLOR_SWATCHES = [
  { hex: '#111827', name: 'Black' },
  { hex: '#1E3A8A', name: 'Navy Blue' },
  { hex: '#4C1D95', name: 'Royal Purple' },
  { hex: '#DC2626', name: 'Crimson Red' },
  { hex: '#047857', name: 'Forest Green' },
  { hex: '#B45309', name: 'Amber' },
];

export const BG_FILL_SWATCHES: Array<{ hex: string | null; name: string }> = [
  { hex: null, name: 'None' },
  { hex: '#FFFFFF', name: 'White' },
  { hex: '#FEF9C3', name: 'Soft Yellow' },
  { hex: '#F3E8FF', name: 'Soft Purple' },
  { hex: '#F1F5F9', name: 'Soft Gray' },
];

export const STROKE_SIZES = [
  { id: 'thin', width: 2 },
  { id: 'medium', width: 4 },
  { id: 'bold', width: 7 },
] as const;

export const WHITEOUT_BRUSH_SIZES = [
  { id: 'thin', width: 10 },
  { id: 'medium', width: 18 },
  { id: 'bold', width: 30 },
] as const;

interface PdfEditorToolbarDrawerProps {
  t: TranslationDict;
  activeTool: PdfEditorTool;
  onCloseDrawer: () => void;

  // Edit / Cut Text props
  editTextSubMode: EditTextSubMode;
  onEditTextSubModeChange: (mode: EditTextSubMode) => void;
  hasSelectableTextOnPage: boolean;
  whiteoutBrushWidth: number;
  onWhiteoutBrushWidthChange: (w: number) => void;

  // Add / Customize Text props
  textInputRef: React.RefObject<HTMLInputElement | null>;
  selectedText: TextAnnotation | null;
  draftText: string;
  onDraftTextChange: (val: string) => void;
  textFontSize: number;
  onTextFontSizeChange: (size: number) => void;
  textColor: string;
  onTextColorChange: (hex: string) => void;
  textWeight: TextFontWeight;
  onTextWeightChange: (w: TextFontWeight) => void;
  textStyle: TextFontStyle;
  onTextStyleChange: (s: TextFontStyle) => void;
  textBgColor: string | null;
  onTextBgColorChange: (hex: string | null) => void;
  onUpdateSelectedText: (patch: Partial<TextAnnotation>, commitNow?: boolean) => void;
  onAddTextBox: () => void;
  onDeleteSelectedText: () => void;

  // Draw props
  drawColor: string;
  onDrawColorChange: (hex: string) => void;
  drawWidth: number;
  onDrawWidthChange: (w: number) => void;
  activePageStrokeCount: number;
  onClearPageStrokes: () => void;

  // Merge props
  merging: boolean;
  mergingLibraryId: string | null;
  libraryPdfItems: HistoryItem[];
  onMergeDeviceFile: (files: FileList | null) => void;
  onMergeLibraryItem: (item: HistoryItem) => void;
}

export const PdfEditorToolbarDrawer: React.FC<PdfEditorToolbarDrawerProps> = ({
  t,
  activeTool,
  onCloseDrawer,
  editTextSubMode,
  onEditTextSubModeChange,
  hasSelectableTextOnPage,
  whiteoutBrushWidth,
  onWhiteoutBrushWidthChange,
  textInputRef,
  selectedText,
  draftText,
  onDraftTextChange,
  textFontSize,
  onTextFontSizeChange,
  textColor,
  onTextColorChange,
  textWeight,
  onTextWeightChange,
  textStyle,
  onTextStyleChange,
  textBgColor,
  onTextBgColorChange,
  onUpdateSelectedText,
  onAddTextBox,
  onDeleteSelectedText,
  drawColor,
  onDrawColorChange,
  drawWidth,
  onDrawWidthChange,
  activePageStrokeCount,
  onClearPageStrokes,
  merging,
  mergingLibraryId,
  libraryPdfItems,
  onMergeDeviceFile,
  onMergeLibraryItem,
}) => {
  const effectiveFontSize = clampFontSize(selectedText?.fontSize ?? textFontSize);
  const effectiveColor = selectedText?.colorHex ?? textColor;
  const effectiveWeight: TextFontWeight = selectedText?.fontWeight ?? textWeight;
  const effectiveStyle: TextFontStyle = selectedText?.fontStyle ?? textStyle;
  const effectiveBgColor: string | null =
    selectedText !== null ? (selectedText.bgColorHex ?? null) : textBgColor;

  const applyFontSize = (nextSize: number) => {
    const clamped = clampFontSize(nextSize);
    onTextFontSizeChange(clamped);
    if (selectedText) onUpdateSelectedText({ fontSize: clamped }, true);
  };

  const applyTextColor = (hex: string) => {
    onTextColorChange(hex);
    if (selectedText) onUpdateSelectedText({ colorHex: hex }, true);
  };

  const applyWeight = (w: TextFontWeight) => {
    onTextWeightChange(w);
    if (selectedText) onUpdateSelectedText({ fontWeight: w }, true);
  };

  const applyStyle = (s: TextFontStyle) => {
    onTextStyleChange(s);
    if (selectedText) onUpdateSelectedText({ fontStyle: s }, true);
  };

  const applyBgColor = (hex: string | null) => {
    onTextBgColorChange(hex);
    if (selectedText) onUpdateSelectedText({ bgColorHex: hex }, true);
  };

  return (
    <div className="shrink-0 bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] max-h-[38vh] overflow-y-auto">
      <div className="max-w-3xl mx-auto">
        {activeTool === 'editText' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {editTextSubMode === 'select'
                  ? hasSelectableTextOnPage
                    ? t.pdfEditor.editTextPanel.selectHint
                    : t.pdfEditor.editTextPanel.selectEmptyHint
                  : editTextSubMode === 'whiteoutBox'
                  ? t.pdfEditor.editTextPanel.whiteoutBoxHint
                  : t.pdfEditor.editTextPanel.whiteoutBrushHint}
              </span>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label={t.common.close}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label={t.pdfEditor.tools.editText}
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                {(
                  [
                    {
                      id: 'select' as const,
                      label: t.pdfEditor.editTextPanel.selectMode,
                      icon: TextCursorInput,
                    },
                    {
                      id: 'whiteoutBox' as const,
                      label: t.pdfEditor.editTextPanel.whiteoutBox,
                      icon: SquareDashed,
                    },
                    {
                      id: 'whiteoutBrush' as const,
                      label: t.pdfEditor.editTextPanel.whiteoutBrush,
                      icon: Eraser,
                    },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = editTextSubMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onEditTextSubModeChange(mode.id)}
                      className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {editTextSubMode === 'whiteoutBrush' && (
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1.5">
                    {t.pdfEditor.editTextPanel.brushSize}
                  </span>
                  {WHITEOUT_BRUSH_SIZES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onWhiteoutBrushWidthChange(s.width)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        Math.abs(whiteoutBrushWidth - s.width) < 3
                          ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.pdfEditor.drawPanel[s.id]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTool === 'text' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {selectedText ? t.pdfEditor.textPanel.dragHint : t.pdfEditor.textPanel.hint}
              </span>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label={t.common.close}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Text input + Add Text Box + Delete Box */}
            <div className="flex items-center gap-2">
              <input
                ref={textInputRef}
                type="text"
                value={selectedText ? selectedText.text : draftText}
                onChange={(e) => {
                  if (selectedText) {
                    onUpdateSelectedText({ text: e.target.value }, false);
                  } else {
                    onDraftTextChange(e.target.value);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !selectedText) {
                    e.preventDefault();
                    onAddTextBox();
                  }
                }}
                placeholder={t.pdfEditor.textPanel.placeholder}
                aria-label={t.pdfEditor.tools.text}
                className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
              />
              <button
                type="button"
                onClick={onAddTextBox}
                className="min-h-[40px] px-3 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.pdfEditor.textPanel.addBtn}</span>
              </button>
              {selectedText && (
                <button
                  type="button"
                  onClick={onDeleteSelectedText}
                  aria-label={t.pdfEditor.textPanel.deleteSelected}
                  title={t.pdfEditor.textPanel.deleteSelected}
                  className="min-h-[40px] px-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1 text-xs font-semibold shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.pdfEditor.textPanel.deleteSelected}</span>
                </button>
              )}
            </div>

            {/* Extended Font Size Bar: +/- Fine-Tune + Scrollable Quick Presets (4pt to 96pt) */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 shrink-0">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-0.5">
                  {t.pdfEditor.textPanel.fontSize}
                </span>
                <button
                  type="button"
                  aria-label="Decrease font size"
                  disabled={effectiveFontSize <= 4}
                  onClick={() => applyFontSize(stepFontSize(effectiveFontSize, -1))}
                  className="min-h-[32px] min-w-[32px] rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="active-font-size"
                  className="w-10 text-center text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                >
                  {effectiveFontSize}pt
                </span>
                <button
                  type="button"
                  aria-label="Increase font size"
                  disabled={effectiveFontSize >= 96}
                  onClick={() => applyFontSize(stepFontSize(effectiveFontSize, 1))}
                  className="min-h-[32px] min-w-[32px] rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div
                role="group"
                aria-label="Font size presets"
                className="flex items-center gap-1 overflow-x-auto py-0.5 no-scrollbar"
              >
                {FONT_SIZE_PRESETS.map((sz) => {
                  const active = effectiveFontSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      aria-label={`Font size ${sz}pt`}
                      aria-pressed={active}
                      onClick={() => applyFontSize(sz)}
                      className={`min-h-[30px] px-2 rounded-lg text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#4C1D95] text-white dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weight + Font Family + Text Color + Optional Background Fill */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Weight: Normal / Bold */}
                <div
                  role="group"
                  aria-label={t.pdfEditor.textPanel.weight}
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                >
                  <button
                    type="button"
                    aria-pressed={effectiveWeight === 'normal'}
                    onClick={() => applyWeight('normal')}
                    className={`min-h-[30px] px-2 rounded-md text-[11px] font-medium transition-colors ${
                      effectiveWeight === 'normal'
                        ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.pdfEditor.textPanel.normal}
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveWeight === 'bold'}
                    onClick={() => applyWeight('bold')}
                    className={`min-h-[30px] px-2 rounded-md text-[11px] font-bold inline-flex items-center gap-0.5 transition-colors ${
                      effectiveWeight === 'bold'
                        ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bold className="w-3 h-3" />
                    <span>{t.pdfEditor.textPanel.bold}</span>
                  </button>
                </div>

                {/* Font Style: Sans / Serif / Mono */}
                <div
                  role="group"
                  aria-label={t.pdfEditor.textPanel.fontStyle}
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                >
                  {(
                    [
                      { id: 'sans' as const, label: t.pdfEditor.textPanel.sans, cls: 'font-sans' },
                      { id: 'serif' as const, label: t.pdfEditor.textPanel.serif, cls: 'font-serif' },
                      { id: 'mono' as const, label: t.pdfEditor.textPanel.mono, cls: 'font-mono' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={effectiveStyle === st.id}
                      onClick={() => applyStyle(st.id)}
                      className={`min-h-[30px] px-2 rounded-md text-[11px] font-semibold transition-colors ${st.cls} ${
                        effectiveStyle === st.id
                          ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Color + Background Fill */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t.pdfEditor.textPanel.color}
                  </span>
                  {COLOR_SWATCHES.map((sw) => {
                    const activeColor = effectiveColor.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        aria-label={`${t.pdfEditor.textPanel.color}: ${sw.name}`}
                        onClick={() => applyTextColor(sw.hex)}
                        style={{ backgroundColor: sw.hex }}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          activeColor
                            ? 'border-amber-400 scale-110 ring-2 ring-[#4C1D95]/30'
                            : 'border-white dark:border-slate-700'
                        }`}
                      />
                    );
                  })}
                  <label
                    title="Custom color"
                    className="relative w-6 h-6 rounded-full p-[2px] overflow-hidden cursor-pointer flex items-center justify-center shadow-xs"
                    style={{
                      background:
                        'conic-gradient(from 0deg, #EF4444, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #EF4444)',
                    }}
                  >
                    <span className="w-full h-full rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                      <Palette className="w-3 h-3" style={{ color: effectiveColor }} />
                    </span>
                    <input
                      type="color"
                      aria-label="Custom text color"
                      value={effectiveColor}
                      onChange={(e) => applyTextColor(e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t.pdfEditor.textPanel.bgFill}
                  </span>
                  {BG_FILL_SWATCHES.map((sw) => {
                    const active =
                      sw.hex === null
                        ? !effectiveBgColor
                        : (effectiveBgColor || '').toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.name}
                        type="button"
                        aria-label={`${t.pdfEditor.textPanel.bgFill}: ${sw.name}`}
                        aria-pressed={active}
                        onClick={() => applyBgColor(sw.hex)}
                        style={sw.hex ? { backgroundColor: sw.hex } : undefined}
                        className={`w-6 h-6 rounded-md border flex items-center justify-center transition-transform ${
                          active
                            ? 'border-[#4C1D95] dark:border-amber-400 ring-2 ring-[#4C1D95]/30 scale-105'
                            : 'border-slate-300 dark:border-slate-600'
                        } ${!sw.hex ? 'bg-slate-50 dark:bg-slate-800 text-slate-500' : ''}`}
                      >
                        {!sw.hex && <Ban className="w-3 h-3" />}
                      </button>
                    );
                  })}
                  <label
                    title="Custom fill color"
                    className="relative w-6 h-6 rounded-md p-[2px] overflow-hidden cursor-pointer flex items-center justify-center shadow-xs"
                    style={{
                      background:
                        'conic-gradient(from 0deg, #EF4444, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #EF4444)',
                    }}
                  >
                    <span className="w-full h-full rounded-[4px] bg-white dark:bg-slate-900 flex items-center justify-center">
                      <Palette
                        className="w-3 h-3"
                        style={{ color: effectiveBgColor || '#64748B' }}
                      />
                    </span>
                    <input
                      type="color"
                      aria-label="Custom background fill color"
                      value={effectiveBgColor || '#ffffff'}
                      onChange={(e) => applyBgColor(e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTool === 'draw' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.pdfEditor.drawPanel.hint}
              </span>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label={t.common.close}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t.pdfEditor.drawPanel.color}
                </span>
                {COLOR_SWATCHES.slice(0, 4).map((sw) => {
                  const active = drawColor.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={`${t.pdfEditor.drawPanel.color}: ${sw.name}`}
                      onClick={() => onDrawColorChange(sw.hex)}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        active
                          ? 'border-amber-400 scale-110 ring-2 ring-[#4C1D95]/30'
                          : 'border-white dark:border-slate-700'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {STROKE_SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onDrawWidthChange(s.width)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      Math.abs(drawWidth - s.width) < 0.6
                        ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.pdfEditor.drawPanel[s.id]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={activePageStrokeCount === 0}
                onClick={onClearPageStrokes}
                className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40"
              >
                {t.pdfEditor.drawPanel.clearPage}
              </button>
            </div>
          </div>
        )}

        {activeTool === 'merge' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.pdfEditor.mergePanel.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t.pdfEditor.mergePanel.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label={t.common.close}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="relative overflow-hidden min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={merging}
                aria-label={t.pdfEditor.mergePanel.appendDeviceBtn}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => {
                  onMergeDeviceFile(e.target.files);
                  e.target.value = '';
                }}
              />
              {merging ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>
                {merging ? t.pdfEditor.mergePanel.appending : t.pdfEditor.mergePanel.appendDeviceBtn}
              </span>
            </label>

            {libraryPdfItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t.pdfEditor.mergePanel.appendLibraryTitle}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {libraryPdfItems.slice(0, 8).map((item) => {
                    const busy = mergingLibraryId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={merging || mergingLibraryId !== null}
                        onClick={() => onMergeLibraryItem(item)}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-[#4C1D95] dark:hover:border-amber-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4C1D95] dark:text-amber-400" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-[#4C1D95] dark:text-amber-400" />
                        )}
                        <span className="max-w-[140px] truncate">{item.name}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(item.sizeBytes)}
                        </span>
                        <span className="text-[#4C1D95] dark:text-amber-300 font-bold">
                          + {t.pdfEditor.mergePanel.appendBtn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
