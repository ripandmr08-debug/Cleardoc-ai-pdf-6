import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Camera,
  Clipboard,
  FolderOpen,
  Globe,
  Mic,
  Moon,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { AppLanguage, SettingsSection } from '../types';
import { TranslationDict } from '../i18n/translations';

interface SettingsTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  onLangChange: (lang: AppLanguage) => void;
  dark: boolean;
  onDarkChange: (dark: boolean) => void;
  desktopMode?: boolean;
  initialSection: SettingsSection;
  historyCount: number;
  scannedPageCount: number;
  hasSignature: boolean;
  onClearLocalData: () => void;
  onBack: () => void;
}

const LANGUAGE_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'hi', label: 'हिन्दी' },
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  t,
  lang,
  onLangChange,
  dark,
  onDarkChange,
  desktopMode = false,
  initialSection,
  historyCount,
  scannedPageCount,
  hasSignature,
  onClearLocalData,
  onBack,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    setSection(initialSection);
    setConfirmingReset(false);
  }, [initialSection]);

  const s = t.settings;

  const sectionTabs: Array<{
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'legal', label: s.sections.legal, icon: ShieldCheck },
    { id: 'permissions', label: s.sections.permissions, icon: SlidersHorizontal },
    { id: 'general', label: s.sections.general, icon: Settings },
  ];

  const permissionCards = [
    {
      key: 'camera',
      icon: Camera,
      tag: s.permissions.onDemandTag,
      data: s.permissions.items.camera,
    },
    {
      key: 'files',
      icon: FolderOpen,
      tag: s.permissions.onDemandTag,
      data: s.permissions.items.files,
    },
    {
      key: 'microphone',
      icon: Mic,
      tag: s.permissions.onDemandTag,
      data: s.permissions.items.microphone,
    },
    {
      key: 'internet',
      icon: Globe,
      tag: s.permissions.networkTag,
      data: s.permissions.items.internet,
    },
    {
      key: 'clipboard',
      icon: Clipboard,
      tag: s.permissions.onDemandTag,
      data: s.permissions.items.clipboard,
    },
  ];

  const handleConfirmReset = () => {
    onClearLocalData();
    setConfirmingReset(false);
  };

  return (
    <div className={desktopMode ? 'max-w-5xl mx-auto space-y-5' : 'max-w-2xl mx-auto space-y-5'}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
            <Settings className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {s.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {s.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{s.backToApp}</span>
        </button>
      </div>

      {/* Section Navigation */}
      <div
        role="tablist"
        aria-label={s.title}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
      >
        {sectionTabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSection(tab.id);
                setConfirmingReset(false);
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                active
                  ? 'bg-[#4C1D95] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Privacy Policy & Terms */}
      {section === 'legal' && (
        <div className="space-y-5">
          {/* Privacy Policy Card */}
          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#4C1D95] dark:text-amber-400 shrink-0" />
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {s.legal.privacyTitle}
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {s.legal.lastUpdatedLabel}: {s.legal.lastUpdatedDate}
              </span>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {s.legal.privacyIntro}
            </p>

            <div className="space-y-3.5">
              {s.legal.privacyPoints.map((point) => (
                <section key={point.heading} className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {point.heading}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {point.body}
                  </p>
                </section>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSection('general')}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>{s.legal.clearDataInlineBtn}</span>
              </button>
            </div>
          </article>

          {/* Terms of Use & AI Disclaimer Card */}
          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <Scale className="w-5 h-5 text-[#4C1D95] dark:text-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {s.legal.termsTitle}
              </h2>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {s.legal.termsIntro}
            </p>

            {/* AI Accuracy Disclaimer Callout */}
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200">
                  {s.legal.aiNoticeTitle}
                </h3>
                <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-100/85 leading-relaxed">
                  {s.legal.aiNoticeBody}
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              {s.legal.termsPoints.map((point) => (
                <section key={point.heading} className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {point.heading}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {point.body}
                  </p>
                </section>
              ))}
            </div>
          </article>
        </div>
      )}

      {/* 2. Minimal, Store-Friendly Permissions */}
      {section === 'permissions' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {s.permissions.introTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {s.permissions.introDesc}
            </p>
          </div>

          <div className={desktopMode ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'}>
            {permissionCards.map(({ key, icon: Icon, tag, data }) => (
              <section
                key={key}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {data.name}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg shrink-0">
                    {tag}
                  </span>
                </div>

                <dl className="space-y-2 text-xs sm:text-sm">
                  <div>
                    <dt className="font-semibold text-slate-800 dark:text-slate-200">
                      {s.permissions.whyLabel}
                    </dt>
                    <dd className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {data.why}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-800 dark:text-slate-200">
                      {s.permissions.fallbackLabel}
                    </dt>
                    <dd className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {data.fallback}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-800 dark:text-slate-200">
                      {s.permissions.manageLabel}
                    </dt>
                    <dd className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {data.manage}
                    </dd>
                  </div>
                </dl>
              </section>
            ))}
          </div>

          {/* Never Requested Permissions */}
          <section className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Ban className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {s.permissions.notUsedTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  {s.permissions.notUsedDesc}
                </p>
              </div>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 pt-1">
              {s.permissions.notUsedList.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3 py-2"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* 3. General Preferences & Clear Local Data */}
      {section === 'general' && (
        <div className="space-y-4">
          {/* Language */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {s.general.languageTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {s.general.languageDesc}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onLangChange(opt.code)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    lang === opt.code
                      ? 'bg-[#4C1D95] text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Theme */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {s.general.themeTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {s.general.themeDesc}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => onDarkChange(false)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  !dark
                    ? 'bg-[#4C1D95] text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>{s.general.lightMode}</span>
              </button>
              <button
                type="button"
                onClick={() => onDarkChange(true)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  dark
                    ? 'bg-[#4C1D95] text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>{s.general.darkMode}</span>
              </button>
            </div>
          </section>

          {/* Clear Local Data */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {s.general.dataTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {s.general.dataDesc}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5">
                <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {historyCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  {s.general.historyCountLabel}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5">
                <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {scannedPageCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  {s.general.scannedCountLabel}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5">
                <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {hasSignature ? s.general.savedYes : s.general.savedNo}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  {s.general.signatureSavedLabel}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {s.general.prefsKeptNote}
            </p>

            {confirmingReset ? (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-medium text-rose-900 dark:text-rose-200">
                  {s.general.confirmPrompt}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {s.general.cancelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-semibold hover:bg-rose-700"
                  >
                    {s.general.confirmBtn}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-rose-700 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>{s.general.clearBtn}</span>
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
