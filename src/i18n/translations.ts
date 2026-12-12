import { AppLanguage } from '../types';

export interface TranslationDict {
  appName: string;
  appShort: string;
  tabs: {
    scan: string;
    scanShort: string;
    pdf2text: string;
    pdf2textShort: string;
    signature: string;
    signatureShort: string;
    pdf: string;
    pdfShort: string;
    ai: string;
    aiShort: string;
    voice: string;
    voiceShort: string;
  };
  theme: {
    light: string;
    dark: string;
    toggleTooltip: string;
  };
  viewMode: {
    desktopLabel: string;
    desktopShort: string;
    mobileLabel: string;
    switchToDesktop: string;
    switchToMobile: string;
    desktopEnabledToast: string;
    mobileEnabledToast: string;
  };
  shareApk: {
    label: string;
    tooltip: string;
    copiedToast: string;
    sharedToast: string;
    copyFailedToast: string;
  };
  shareModal: {
    title: string;
    subtitle: string;
    downloadPdf: string;
    copyLink: string;
    creatingLink: string;
    linkCopied: string;
    linkCopiedShort: string;
    linkCopyFailed: string;
    linkReadyLabel: string;
    localLinkNote: string;
    fileUnavailable: string;
  };
  pwa: {
    install: string;
    installIOS: string;
    iosTitle: string;
    iosStep1: string;
    iosStep2: string;
    close: string;
    offline: string;
    localOcrFallback: string;
    localOcrRunning: string;
    localOcrUnavailable: string;
  };
  common: {
    pages: string;
    page: string;
    cancel: string;
    apply: string;
    reset: string;
    done: string;
    clear: string;
    delete: string;
    download: string;
    share: string;
    preview: string;
    upload: string;
    processing: string;
    copy: string;
    copied: string;
    close: string;
    addRow: string;
    addColumn: string;
    save: string;
    optional: string;
    of: string;
    back: string;
    noPagesYet: string;
    goToScan: string;
    privacyNote: string;
  };
  unsavedWarning: string;
  pdfToText: {
    title: string;
    subtitle: string;
    uploadPdf: string;
    changePdf: string;
    langHint: string;
    modeAuto: string;
    modeAiOcr: string;
    dropTitle: string;
    dropHint: string;
    readingPageStatus: string;
    ocrPageStatus: string;
    stop: string;
    reExtract: string;
    outputLabel: string;
    copyText: string;
    downloadTxt: string;
    downloadPdf: string;
    pdfDownloadedToast: string;
    localOcrBadge: string;
    freeLocalMode: string;
    streamingPlaceholder: string;
    emptyPlaceholder: string;
    emptyPage: string;
    noTextFound: string;
    doneToast: string;
    stoppedToast: string;
    copyFailed: string;
    downloadedTxt: string;
  };
  signatureHub: {
    title: string;
    subtitle: string;
    scanPhotoBtn: string;
    stepOneTitle: string;
    stepTwoTitle: string;
    emptySigTitle: string;
    emptySigHint: string;
    downloadSoloPdf: string;
    soloPdfDownloaded: string;
    adjustPosition: string;
    useScannedTitle: string;
    useScannedHint: string;
    openHubBtn: string;
  };
  scan: {
    heroTitle: string;
    heroSubtitle: string;
    captureCamera: string;
    uploadGallery: string;
    coreToolsTitle: string;
    coreAutoCropSub: string;
    corePdfToTextSub: string;
    coreSignatureSub: string;
    autoCropping: string;
    autoCroppedToast: string;
    autoCroppedLocalToast: string;
    autoCropToggleLabel: string;
    autoCropOn: string;
    autoCropOff: string;
    autoCropAlreadyClean: string;
    autoCropError: string;
    rerunAutoCrop: string;
    cropResetToast: string;
    autoTextStreaming: string;
    extractAgain: string;
    quickActionsTitle: string;
    shortcuts: {
      deblur: string;
      deblurSub: string;
      idCard: string;
      idCardSub: string;
      under200: string;
      under200Sub: string;
      handwriting: string;
      handwritingSub: string;
      mergeSplit: string;
      mergeSplitSub: string;
      voicePdf: string;
      voicePdfSub: string;
    };
    stepCapture: string;
    stepEnhance: string;
    stepExport: string;
    pageManager: string;
    addMore: string;
    moveUp: string;
    moveDown: string;
    rotate90: string;
    deletePage: string;
    goExportPdf: string;
    openInAi: string;
    studioModes: {
      enhance: string;
      crop: string;
      autoText: string;
      redact: string;
    };
    filters: {
      original: string;
      magic: string;
      bw: string;
      crisp: string;
      grayscale: string;
      vivid: string;
    };
    bwSensitivity: string;
    bwLighter: string;
    bwBolder: string;
    brightness: string;
    contrast: string;
    sharpness: string;
    holdCompare: string;
    showingOriginal: string;
    applyCurrent: string;
    applyAll: string;
    resetEdits: string;
    tiltLabel: string;
    cropLeft: string;
    cropRight: string;
    cropTop: string;
    cropBottom: string;
    cropHint: string;
    resetCrop: string;
    redactHint: string;
    redactBlack: string;
    redactBlur: string;
    undoRedact: string;
    clearRedacts: string;
    cameraModalTitle: string;
    takePhoto: string;
    switchCamera: string;
    cameraDenied: string;
    idModal: {
      title: string;
      subtitle: string;
      frontLabel: string;
      backLabel: string;
      uploadFront: string;
      uploadBack: string;
      addToPages: string;
      downloadA4: string;
      needBoth: string;
      cutGuide: string;
    };
    deblurModeActive: string;
    emptyTitle: string;
    emptyBody: string;
  };
  pdf: {
    subCreate: string;
    subToolkit: string;
    subResizer: string;
    fileName: string;
    fileNamePlaceholder: string;
    aiAutoName: string;
    autoNaming: string;
    layoutTitle: string;
    pageSize: string;
    sizeA4: string;
    sizeLetter: string;
    sizeFit: string;
    orientation: string;
    portrait: string;
    landscape: string;
    margins: string;
    marginNone: string;
    marginSmall: string;
    marginNormal: string;
    pageNumbers: string;
    compressTitle: string;
    originalSize: string;
    under500: string;
    under200: string;
    under100: string;
    estimatedSize: string;
    calculating: string;
    securityTitle: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    stampLabel: string;
    stampNone: string;
    watermarkLabel: string;
    watermarkPlaceholder: string;
    signatureLabel: string;
    drawSignature: string;
    changeSignature: string;
    removeSignature: string;
    signatureModalTitle: string;
    signatureHint: string;
    signatureDrawTab: string;
    signatureUploadTab: string;
    signatureUploadHint: string;
    signatureTakePhoto: string;
    signatureChoosePhoto: string;
    signatureChangePhoto: string;
    signatureInkThreshold: string;
    signatureCleanerBg: string;
    signatureDarkerInk: string;
    signatureInkColor: string;
    signatureToneOriginal: string;
    signatureToneBlack: string;
    signatureToneBlue: string;
    signatureCropArea: string;
    sigAiDetecting: string;
    sigAiApplied: string;
    sigAiNotFound: string;
    sigAiError: string;
    sigAiAutoExtract: string;
    sigRemoveLines: string;
    sigCopyPng: string;
    sigCopyShort: string;
    sigCopiedPng: string;
    sigCopiedFallback: string;
    sigPasteButton: string;
    sigPastedOk: string;
    sigPasteEmpty: string;
    sigSaveAndPlace: string;
    saveSignature: string;
    sigPlaceButton: string;
    sigPlaceTitle: string;
    sigPlaceHint: string;
    sigPositionLabel: string;
    sigPosBottomLeft: string;
    sigPosBottomCenter: string;
    sigPosBottomRight: string;
    sigPosCustom: string;
    sigSizeLabel: string;
    sigTargetPageLabel: string;
    sigPageLast: string;
    sigPageFirst: string;
    sigPageAll: string;
    sigPageSpecific: string;
    qrLabel: string;
    qrPlaceholder: string;
    qrRemove: string;
    qrHintUpi: string;
    qrHintUrl: string;
    qrCaptionUpi: string;
    qrCaptionLink: string;
    previewPdf: string;
    downloadPdf: string;
    sharePdf: string;
    exportPdf: string;
    exportSharePdf: string;
    exportMenu: {
      title: string;
      download: string;
      saving: string;
      whatsapp: string;
      opening: string;
      moreShare: string;
      sharing: string;
      print: string;
      preparing: string;
      whatsappFallbackHint: string;
      openWhatsapp: string;
    };
    previewTitle: string;
    buildingPdf: string;
    emptyCreateTitle: string;
    emptyCreateBody: string;
    toolkit: {
      mergeTitle: string;
      mergeDesc: string;
      selectPdfs: string;
      mergeNow: string;
      needTwoPdfs: string;
      splitTitle: string;
      splitDesc: string;
      selectOnePdf: string;
      totalPages: string;
      pageRangeLabel: string;
      pageRangePlaceholder: string;
      invalidRange: string;
      extractNow: string;
      toJpgTitle: string;
      toJpgDesc: string;
      convertToJpg: string;
      downloadJpg: string;
      downloadAllJpgs: string;
      compressTitle: string;
      compressDesc: string;
      targetSize: string;
      compressNow: string;
      originalLabel: string;
      resultLabel: string;
      renderingPage: string;
      optimizingPdf: string;
      signTitle: string;
      signDesc: string;
      selectPdfOrLetter: string;
      invalidPdfOrLetter: string;
      signNow: string;
      needSignature: string;
    };
    resizer: {
      title: string;
      desc: string;
      presetLabel: string;
      passportLabel: string;
      signatureLabel: string;
      uploadPrompt: string;
      changePhoto: string;
      dimensionsLabel: string;
      printSizeLabel: string;
      originalLabel: string;
      outputLabel: string;
      underLimit: string;
      autoCropNotePassport: string;
      autoCropNoteSignature: string;
      downloadJpg: string;
      emptyPreview: string;
    };
  };
  ai: {
    title: string;
    subtitle: string;
    sourceTitle: string;
    fromScanned: string;
    uploadFresh: string;
    noSourceTitle: string;
    noSourceBody: string;
    tools: {
      ocr: string;
      translate: string;
      table: string;
      chat: string;
    };
    ocrTitle: string;
    ocrDesc: string;
    runOcr: string;
    ocrPlaceholder: string;
    downloadCleanPdf: string;
    translateTitle: string;
    translateDesc: string;
    targetLanguage: string;
    toEnglish: string;
    toBangla: string;
    toHindi: string;
    draftSaved: string;
    resetDraft: string;
    runTranslate: string;
    translatePlaceholder: string;
    downloadTranslatedPdf: string;
    tableTitle: string;
    tableDesc: string;
    runTable: string;
    uploadBillPhoto: string;
    extractingBill: string;
    rowsDetected: string;
    downloadCsv: string;
    tableTitleInput: string;
    chatTitle: string;
    chatDesc: string;
    chipSummary: string;
    chipKeyPoints: string;
    chipStudy: string;
    chipTranslate: string;
    chipLegal: string;
    attachContextLabel: string;
    attachImage: string;
    attachText: string;
    textContextPlaceholder: string;
    useOcrText: string;
    noContextAttached: string;
    voiceAskStart: string;
    voiceAskStop: string;
    chatPlaceholder: string;
    send: string;
    clearChat: string;
    chatEmpty: string;
    exportReplyPdf: string;
    sharePdf: string;
    shareReplyPdf: string;
  };
  voice: {
    title: string;
    subtitle: string;
    dictationLang: string;
    startMic: string;
    stopMic: string;
    listening: string;
    tapToSpeak: string;
    micUnsupported: string;
    micDenied: string;
    polishTitle: string;
    presetLetter: string;
    presetNotes: string;
    presetInvoice: string;
    polishing: string;
    docTitleLabel: string;
    docTitlePlaceholder: string;
    editorPlaceholder: string;
    wordCount: string;
    downloadPdf: string;
    sharePdf: string;
    clearText: string;
    historyTitle: string;
    clearHistory: string;
    noHistory: string;
    sourceLabels: {
      scan: string;
      idcard: string;
      merge: string;
      split: string;
      compress: string;
      ocr: string;
      translate: string;
      voice: string;
      edited: string;
    };
  };
  toasts: {
    pagesAdded: string;
    appliedToCurrent: string;
    appliedToAll: string;
    editsReset: string;
    filterError: string;
    invalidImageFile: string;
    pdfGenerateError: string;
    idAdded: string;
    idDownloaded: string;
    pdfDownloaded: string;
    pdfShared: string;
    shareFallback: string;
    autoNameDone: string;
    ocrDone: string;
    translateDone: string;
    tableDone: string;
    csvDownloaded: string;
    polishDone: string;
    mergedDone: string;
    splitDone: string;
    jpgsDone: string;
    compressedDone: string;
    signedDone: string;
    historyCleared: string;
    draftReset: string;
    copiedText: string;
    needText: string;
    needImage: string;
    needContext: string;
    selectPdfFirst: string;
    needTwoPages: string;
    under200Preset: string;
    apiError: string;
    apiKeyError: string;
    quotaError: string;
    pdfReadError: string;
    examJpgDone: string;
    localDataCleared: string;
  };
  settings: {
    title: string;
    subtitle: string;
    backToApp: string;
    footerLink: string;
    sections: {
      legal: string;
      permissions: string;
      general: string;
    };
    general: {
      languageTitle: string;
      languageDesc: string;
      themeTitle: string;
      themeDesc: string;
      lightMode: string;
      darkMode: string;
      dataTitle: string;
      dataDesc: string;
      historyCountLabel: string;
      scannedCountLabel: string;
      signatureSavedLabel: string;
      savedYes: string;
      savedNo: string;
      prefsKeptNote: string;
      clearBtn: string;
      confirmPrompt: string;
      confirmBtn: string;
      cancelBtn: string;
    };
    permissions: {
      introTitle: string;
      introDesc: string;
      whyLabel: string;
      fallbackLabel: string;
      manageLabel: string;
      onDemandTag: string;
      networkTag: string;
      items: {
        camera: { name: string; why: string; fallback: string; manage: string };
        files: { name: string; why: string; fallback: string; manage: string };
        microphone: { name: string; why: string; fallback: string; manage: string };
        internet: { name: string; why: string; fallback: string; manage: string };
        clipboard: { name: string; why: string; fallback: string; manage: string };
      };
      notUsedTitle: string;
      notUsedDesc: string;
      notUsedList: string[];
    };
    legal: {
      lastUpdatedLabel: string;
      lastUpdatedDate: string;
      privacyTitle: string;
      privacyIntro: string;
      privacyPoints: Array<{ heading: string; body: string }>;
      clearDataInlineBtn: string;
      termsTitle: string;
      termsIntro: string;
      termsPoints: Array<{ heading: string; body: string }>;
      aiNoticeTitle: string;
      aiNoticeBody: string;
    };
  };
  pdfEditor: {
    buttonLabel: string;
    quickSub: string;
    pickerTitle: string;
    pickerSubtitle: string;
    chooseDeviceTitle: string;
    chooseDeviceDesc: string;
    chooseDeviceBtn: string;
    librarySectionTitle: string;
    libraryEmpty: string;
    openInEditor: string;
    loadingDoc: string;
    saveButton: string;
    savingButton: string;
    savedToast: string;
    saveError: string;
    loadError: string;
    invalidPdfError: string;
    fileUnavailable: string;
    mergedToast: string;
    undo: string;
    redo: string;
    tools: {
      editText: string;
      text: string;
      draw: string;
      pages: string;
      merge: string;
    };
    editTextPanel: {
      selectMode: string;
      whiteoutBox: string;
      whiteoutBrush: string;
      selectHint: string;
      selectEmptyHint: string;
      whiteoutBoxHint: string;
      whiteoutBrushHint: string;
      cutEraseBtn: string;
      editReplaceBtn: string;
      brushSize: string;
    };
    textPanel: {
      hint: string;
      addBtn: string;
      placeholder: string;
      fontSize: string;
      color: string;
      deleteSelected: string;
      dragHint: string;
      weight: string;
      normal: string;
      bold: string;
      fontStyle: string;
      sans: string;
      serif: string;
      mono: string;
      bgFill: string;
      bgNone: string;
    };
    drawPanel: {
      hint: string;
      color: string;
      strokeSize: string;
      thin: string;
      medium: string;
      bold: string;
      undo: string;
      clearPage: string;
    };
    pagesPanel: {
      title: string;
      hint: string;
      rotate: string;
      moveEarlier: string;
      moveLater: string;
      deletePage: string;
      cannotDeleteLast: string;
      doneViewing: string;
    };
    mergePanel: {
      title: string;
      desc: string;
      appendDeviceBtn: string;
      appendLibraryTitle: string;
      noLibraryPdfs: string;
      appending: string;
      appendBtn: string;
    };
  };
}

export const translations: Record<AppLanguage, TranslationDict> = {
  en: {
    appName: 'ClearDoc AI PDF Pro',
    appShort: 'ClearDoc',
    tabs: {
      scan: 'Photo Auto Crop',
      scanShort: 'Crop',
      pdf2text: 'PDF to Text',
      pdf2textShort: 'PDF→Txt',
      signature: 'Signature',
      signatureShort: 'Sign',
      pdf: 'PDF Studio',
      pdfShort: 'PDF',
      ai: 'AI Studio',
      aiShort: 'AI',
      voice: 'Voice',
      voiceShort: 'Voice',
    },
    theme: {
      light: 'Light mode',
      dark: 'Dark mode',
      toggleTooltip: 'Switch light or dark theme',
    },
    viewMode: {
      desktopLabel: 'Desktop Mode',
      desktopShort: 'Desktop',
      mobileLabel: 'Mobile View',
      switchToDesktop: 'Switch to Desktop Mode (wider layout)',
      switchToMobile: 'Desktop Mode ON — tap to switch to Mobile View',
      desktopEnabledToast: 'Desktop Mode enabled — wider workspace active.',
      mobileEnabledToast: 'Switched to Mobile View.',
    },
    shareApk: {
      label: 'Share APK',
      tooltip: 'Share ClearDoc AI PDF APK',
      copiedToast: 'APK link copied!',
      sharedToast: 'APK link shared!',
      copyFailedToast: 'Could not copy APK link automatically.',
    },
    shareModal: {
      title: 'Share PDF',
      subtitle: 'Direct file sharing is not supported in this browser. Download the PDF or copy a shareable link to send via WhatsApp or Email.',
      downloadPdf: 'Download PDF',
      copyLink: 'Copy Shareable Link',
      creatingLink: 'Creating Link…',
      linkCopied: 'Shareable PDF link copied!',
      linkCopiedShort: 'Link Copied!',
      linkCopyFailed: 'Could not copy link automatically. Select and copy the link below.',
      linkReadyLabel: 'Shareable Link',
      localLinkNote: 'Offline mode — link works inside this browser session. Download PDF to share across devices.',
      fileUnavailable: 'This older record was saved before offline file caching. Please export the PDF again to share it.',
    },
    pwa: {
      install: 'Install App',
      installIOS: 'Install',
      iosTitle: 'Install on iPhone / iPad',
      iosStep1: 'Tap the Share button in the Safari toolbar.',
      iosStep2: 'Scroll down and tap Add to Home Screen.',
      close: 'Close',
      offline: 'Offline mode — Auto-Crop, filters, signature & PDF tools run locally.',
      localOcrFallback: 'Using free local OCR on your device.',
      localOcrRunning: 'Running free local OCR on your device…',
      localOcrUnavailable: 'Offline OCR needs this language pack cached once online. Connect briefly and try again.',
    },
    common: {
      pages: 'pages',
      page: 'Page',
      cancel: 'Cancel',
      apply: 'Apply',
      reset: 'Reset',
      done: 'Done',
      clear: 'Clear',
      delete: 'Delete',
      download: 'Download',
      share: 'Share',
      preview: 'Preview',
      upload: 'Upload',
      processing: 'Processing…',
      copy: 'Copy',
      copied: 'Copied',
      close: 'Close',
      addRow: 'Add Row',
      addColumn: 'Add Column',
      save: 'Save',
      optional: 'Optional',
      of: 'of',
      back: 'Back',
      noPagesYet: 'No scanned pages yet',
      goToScan: 'Open Smart Scan',
      privacyNote: 'On-device PDF tools · AI runs only when requested',
    },
    unsavedWarning: 'You have unsaved scanned pages. Leaving will clear your current scan session.',
    pdfToText: {
      title: 'PDF to Text',
      subtitle: 'Upload any digital or scanned PDF and extract readable Unicode text in English, বাংলা, or हिन्दी.',
      uploadPdf: 'Upload PDF',
      changePdf: 'Change PDF',
      langHint: 'Text language',
      modeAuto: 'Fast Auto',
      modeAiOcr: 'AI OCR (Scanned)',
      dropTitle: 'Select a PDF to extract text',
      dropHint: 'Digital pages extract instantly; scanned pages stream live with AI OCR.',
      readingPageStatus: 'Reading page',
      ocrPageStatus: 'AI OCR scanning page',
      stop: 'Stop',
      reExtract: 'Re-extract',
      outputLabel: 'Extracted Text',
      copyText: 'Copy Text',
      downloadTxt: 'Download .txt',
      downloadPdf: 'Typed PDF',
      pdfDownloadedToast: 'Clean typed PDF downloaded.',
      localOcrBadge: 'Local OCR',
      freeLocalMode: 'Local OCR (Free)',
      streamingPlaceholder: 'Extracting readable text…',
      emptyPlaceholder: 'Extracted text will appear here.',
      emptyPage: 'Blank or unreadable page',
      noTextFound: 'No readable text could be extracted. Try switching to AI OCR mode.',
      doneToast: 'Text extracted from PDF.',
      stoppedToast: 'Extraction stopped. Extracted text kept below.',
      copyFailed: 'Could not copy automatically. Please select the text manually.',
      downloadedTxt: 'Text file downloaded.',
    },
    signatureHub: {
      title: 'Signature',
      subtitle: 'Extract pure transparent ink from a photo or draw smoothly — copy PNG, download as PDF, or place on any letter.',
      scanPhotoBtn: 'Scan Photo (AI)',
      stepOneTitle: '1. Your Transparent Signature',
      stepTwoTitle: '2. Place on Letter / PDF',
      emptySigTitle: 'No signature saved yet',
      emptySigHint: 'Take or upload a photo of your signature on paper for automatic ink-only cleanup, draw below, or paste a PNG.',
      downloadSoloPdf: 'Download Signature as PDF',
      soloPdfDownloaded: 'Signature PDF downloaded.',
      adjustPosition: 'Place & Resize',
      useScannedTitle: 'Sign Current Scanned Pages',
      useScannedHint: 'Place this transparent signature onto your scanned document and export.',
      openHubBtn: 'Open Signature',
    },
    scan: {
      heroTitle: 'Scan, enhance & export print-ready PDFs',
      heroSubtitle: 'Fix blurry photos, redact private details, and convert documents locally in seconds.',
      captureCamera: 'Camera Scan',
      uploadGallery: 'Upload Photos',
      coreToolsTitle: 'Main Tools',
      coreAutoCropSub: 'Pick 1 or more photos — auto-crops edges right away',
      corePdfToTextSub: 'Extract readable text from any PDF & copy in 1 tap',
      coreSignatureSub: 'Clean ink only, copy PNG, PDF, or sign a letter',
      autoCropping: 'AI auto-cropping document…',
      autoCroppedToast: 'Document edges auto-cropped.',
      autoCroppedLocalToast: 'Auto-cropped locally on your device.',
      autoCropToggleLabel: 'Auto-Crop',
      autoCropOn: 'ON',
      autoCropOff: 'OFF',
      autoCropAlreadyClean: 'Photo is already framed cleanly. Use Manual Crop to fine-tune.',
      autoCropError: 'Auto-crop unavailable — keeping full photo. You can use Manual Crop.',
      rerunAutoCrop: 'Re-run Auto Crop',
      cropResetToast: 'Crop reset to full photo.',
      autoTextStreaming: 'Extracting text live…',
      extractAgain: 'Re-extract',
      quickActionsTitle: 'Quick Actions',
      shortcuts: {
        deblur: 'Fix Blurry Photo',
        deblurSub: 'Opens Deblur mode',
        idCard: 'ID Card (Front + Back)',
        idCardSub: 'Centered on 1 A4 page',
        under200: 'Under 200KB PDF',
        under200Sub: 'Job & govt portal preset',
        handwriting: 'Handwriting to PDF',
        handwritingSub: 'AI OCR in EN / BN / HI',
        mergeSplit: 'Merge / Split PDF',
        mergeSplitSub: 'Open PDF Toolkit',
        voicePdf: 'Voice to PDF',
        voicePdfSub: 'Dictate in 3 languages',
      },
      stepCapture: '1. Capture',
      stepEnhance: '2. Enhance',
      stepExport: '3. Export PDF',
      pageManager: 'Scanned Pages',
      addMore: 'Add Pages',
      moveUp: 'Move Up',
      moveDown: 'Move Down',
      rotate90: 'Rotate 90°',
      deletePage: 'Delete Page',
      goExportPdf: 'Continue to PDF',
      openInAi: 'Use in AI Studio',
      studioModes: {
        enhance: 'Enhance',
        crop: 'Manual Crop',
        autoText: 'Auto Text',
        redact: 'Privacy Redact',
      },
      filters: {
        original: 'Original',
        magic: 'Auto Magic Scan',
        bw: 'Pro B&W',
        crisp: 'Crisp Text',
        grayscale: 'Grayscale',
        vivid: 'Photo Vivid',
      },
      bwSensitivity: 'Text Boldness / Sensitivity',
      bwLighter: 'Cleaner Paper',
      bwBolder: 'Bolder / Faint Text',
      brightness: 'Brightness',
      contrast: 'Contrast',
      sharpness: 'Sharpness',
      holdCompare: 'Hold to Compare (Before / After)',
      showingOriginal: 'Original photo',
      applyCurrent: 'Apply to Current Page',
      applyAll: 'Apply to All Pages',
      resetEdits: 'Reset',
      tiltLabel: 'Straighten Tilt',
      cropLeft: 'Left',
      cropRight: 'Right',
      cropTop: 'Top',
      cropBottom: 'Bottom',
      cropHint: 'Drag the corner handles or move the sliders to frame your paper cleanly.',
      resetCrop: 'Reset Frame',
      redactHint: 'Drag across phone numbers, ID numbers, or addresses to hide them permanently.',
      redactBlack: 'Solid Black',
      redactBlur: 'Pixel Blur',
      undoRedact: 'Undo Last',
      clearRedacts: 'Clear All',
      cameraModalTitle: 'Scan with Camera',
      takePhoto: 'Capture Page',
      switchCamera: 'Switch Camera',
      cameraDenied: 'Camera access was denied or unavailable. Use Upload Photos to pick an image instead.',
      idModal: {
        title: 'ID Card (Front + Back) to A4',
        subtitle: 'Upload both sides to place them neatly centered on one print-ready A4 portrait sheet.',
        frontLabel: 'Front Side',
        backLabel: 'Back Side',
        uploadFront: 'Upload Front Image',
        uploadBack: 'Upload Back Image',
        addToPages: 'Add Sheet to Scanner',
        downloadA4: 'Download A4 PDF',
        needBoth: 'Please upload both front and back images.',
        cutGuide: 'Include dashed cut outline',
      },
      deblurModeActive: 'Deblur mode active — select or snap your blurry photo.',
      emptyTitle: 'Ready to scan your first page',
      emptyBody: 'Take a photo with your camera or choose one or more images from your gallery.',
    },
    pdf: {
      subCreate: 'Create PDF',
      subToolkit: 'Edit Existing PDF',
      subResizer: 'Photo & Sign Resizer',
      fileName: 'File Name',
      fileNamePlaceholder: 'ClearDoc_Document',
      aiAutoName: 'AI Auto-Name',
      autoNaming: 'Naming…',
      layoutTitle: 'Page Layout',
      pageSize: 'Page Size',
      sizeA4: 'A4',
      sizeLetter: 'Letter',
      sizeFit: 'Fit to Image',
      orientation: 'Orientation',
      portrait: 'Portrait',
      landscape: 'Landscape',
      margins: 'Margins',
      marginNone: 'None',
      marginSmall: 'Small',
      marginNormal: 'Normal',
      pageNumbers: 'Page Numbers (Page 1 of N)',
      compressTitle: 'Exact KB Target Compressor',
      originalSize: 'Original',
      under500: 'Under 500 KB',
      under200: 'Under 200 KB',
      under100: 'Under 100 KB',
      estimatedSize: 'Estimated size',
      calculating: 'Estimating…',
      securityTitle: 'Security, Stamps & Signature',
      passwordLabel: 'PDF Password Lock',
      passwordPlaceholder: 'Leave blank for no password',
      stampLabel: 'Quick Stamp (with today’s date)',
      stampNone: 'None',
      watermarkLabel: 'Custom Diagonal Watermark',
      watermarkPlaceholder: 'e.g. DRAFT or For Office Use Only',
      signatureLabel: 'Digital Signature (place on any page)',
      drawSignature: 'Draw or Scan Signature',
      changeSignature: 'Change Signature',
      removeSignature: 'Remove',
      signatureModalTitle: 'Add Your Signature',
      signatureHint: 'Sign smoothly using your finger or mouse below.',
      signatureDrawTab: 'Draw',
      signatureUploadTab: 'Scan from Photo / Paper',
      signatureUploadHint: 'Take or upload a photo of your signature on paper. Even faint or zoomed shots are sharpened with shadows removed.',
      signatureTakePhoto: 'Take Photo',
      signatureChoosePhoto: 'Upload Photo',
      signatureChangePhoto: 'Replace',
      signatureInkThreshold: 'Ink Darkness / Cleanup',
      signatureCleanerBg: 'Cleaner Paper',
      signatureDarkerInk: 'Darker / Faint Ink',
      signatureInkColor: 'Ink Color',
      signatureToneOriginal: 'Original',
      signatureToneBlack: 'Black',
      signatureToneBlue: 'Blue',
      signatureCropArea: 'Crop Area',
      sigAiDetecting: 'AI detecting signature ink…',
      sigAiApplied: 'AI isolated the signature ink — background removed & settings tuned.',
      sigAiNotFound: 'No clear signature detected automatically. Use Crop Area to frame it manually.',
      sigAiError: 'AI auto-detect unavailable right now. Adjust Crop Area or Darkness manually.',
      sigAiAutoExtract: 'AI Detect',
      sigRemoveLines: 'Remove notebook lines / border box',
      sigCopyPng: 'Copy Signature (Transparent PNG)',
      sigCopyShort: 'Copy PNG',
      sigCopiedPng: 'Copied as transparent PNG!',
      sigCopiedFallback: 'Clipboard blocked — saved transparent PNG.',
      sigPasteButton: 'Paste PNG',
      sigPastedOk: 'Signature pasted from clipboard.',
      sigPasteEmpty: 'No image found in clipboard (or browser blocked access).',
      sigSaveAndPlace: 'Save & Place',
      saveSignature: 'Save Signature',
      sigPlaceButton: 'Place on Letter / PDF',
      sigPlaceTitle: 'Place & Resize Signature',
      sigPlaceHint: 'Drag the signature or tap directly on the signature line.',
      sigPositionLabel: 'Quick Position',
      sigPosBottomLeft: 'Bottom Left',
      sigPosBottomCenter: 'Bottom Center',
      sigPosBottomRight: 'Bottom Right',
      sigPosCustom: 'Custom position',
      sigSizeLabel: 'Signature Size',
      sigTargetPageLabel: 'Apply to Page',
      sigPageLast: 'Last Page',
      sigPageFirst: 'First Page',
      sigPageAll: 'All Pages',
      sigPageSpecific: 'Page #',
      qrLabel: 'Attach QR Code (bottom-left of last page)',
      qrPlaceholder: 'Paste UPI ID (e.g. name@upi) or website URL',
      qrRemove: 'Remove',
      qrHintUpi: 'Detected UPI ID — encoded as a scannable payment QR.',
      qrHintUrl: 'Encoded as a scannable link QR code.',
      qrCaptionUpi: 'SCAN TO PAY',
      qrCaptionLink: 'SCAN QR',
      previewPdf: 'Preview PDF',
      downloadPdf: 'Download PDF',
      sharePdf: 'Share PDF',
      exportPdf: 'Export PDF',
      exportSharePdf: 'Export & Share PDF',
      exportMenu: {
        title: 'Export Options',
        download: 'Download PDF',
        saving: 'Saving...',
        whatsapp: 'WhatsApp',
        opening: 'Opening...',
        moreShare: 'More Share',
        sharing: 'Sharing...',
        print: 'Print PDF',
        preparing: 'Preparing...',
        whatsappFallbackHint: 'PDF saved to your device. Open WhatsApp to attach and send:',
        openWhatsapp: 'Open WhatsApp',
      },
      previewTitle: 'PDF Preview',
      buildingPdf: 'Building PDF…',
      emptyCreateTitle: 'Add scanned pages to create a PDF',
      emptyCreateBody: 'Capture or upload document photos in Smart Scan, or switch to Edit Existing PDF.',
      toolkit: {
        mergeTitle: 'Merge PDFs',
        mergeDesc: 'Upload two or more PDF files, reorder them, and combine into one PDF.',
        selectPdfs: 'Add PDF Files',
        mergeNow: 'Merge & Download',
        needTwoPdfs: 'Add at least 2 PDF files to merge.',
        splitTitle: 'Split / Extract Pages',
        splitDesc: 'Pick specific pages or ranges (for example: 1-3, 5) to export as a new PDF.',
        selectOnePdf: 'Choose PDF File',
        totalPages: 'Total pages',
        pageRangeLabel: 'Page Ranges',
        pageRangePlaceholder: 'e.g. 1-3, 5',
        invalidRange: 'Enter valid page numbers within the document range.',
        extractNow: 'Extract & Download',
        toJpgTitle: 'PDF to JPG Images',
        toJpgDesc: 'Render every page of an uploaded PDF into sharp, downloadable JPG images.',
        convertToJpg: 'Convert Pages to JPG',
        downloadJpg: 'Save JPG',
        downloadAllJpgs: 'Download All JPGs',
        compressTitle: 'Compress Existing PDF',
        compressDesc: 'Re-optimize PDF pages to fit strictly below your chosen KB portal limit.',
        targetSize: 'Target Size Limit',
        compressNow: 'Compress & Download',
        originalLabel: 'Original',
        resultLabel: 'Compressed',
        renderingPage: 'Processing page',
        optimizingPdf: 'Optimizing PDF size…',
        signTitle: 'Place on Letter / PDF',
        signDesc: 'Upload any PDF or letter photo (JPG/PNG), paste or scan your transparent signature, drag it right above the line, and export.',
        selectPdfOrLetter: 'Choose PDF or Letter Photo',
        invalidPdfOrLetter: 'Please select a valid PDF or image file (JPG, PNG, WebP).',
        signNow: 'Sign & Download PDF',
        needSignature: 'Please draw or scan your signature first.',
      },
      resizer: {
        title: 'Govt Exam Photo & Sign Resizer',
        desc: 'Upload a passport photo or signature to auto-crop, resize to official dimensions, and compress strictly below the portal KB limit.',
        presetLabel: 'Choose Official Preset',
        passportLabel: 'Passport Photo: 3.5×4.5cm, under 50KB',
        signatureLabel: 'Signature: 3.5×1.5cm, under 20KB',
        uploadPrompt: 'Upload Photo or Signature (JPG / PNG)',
        changePhoto: 'Choose Another Image',
        dimensionsLabel: 'Output Pixels',
        printSizeLabel: 'Print Size',
        originalLabel: 'Original',
        outputLabel: 'Ready JPG',
        underLimit: 'Strictly under limit',
        autoCropNotePassport: 'Auto-cropped to 3.5×4.5 cm portrait frame with head-safe alignment.',
        autoCropNoteSignature: 'Excess white margins are auto-trimmed and centered cleanly inside 3.5×1.5 cm.',
        downloadJpg: 'Download JPG',
        emptyPreview: 'Your auto-cropped preview will appear here.',
      },
    },
    ai: {
      title: 'AI Super Studio',
      subtitle: 'Rebuild blurry text, read handwriting, translate across EN / BN / HI, extract bills to Excel, or chat with any page.',
      sourceTitle: 'Document Image',
      fromScanned: 'From Smart Scan',
      uploadFresh: 'Upload Fresh Image',
      noSourceTitle: 'Choose a document to analyze',
      noSourceBody: 'Select any scanned page from your session or upload a fresh photo above.',
      tools: {
        ocr: 'Blur Rebuild & OCR',
        translate: 'Translator',
        table: 'Bill / Table CSV',
        chat: 'Explainer & Chat',
      },
      ocrTitle: 'AI Extreme Blur Rebuild & Handwriting-to-PDF',
      ocrDesc: 'Reads blurry prints and handwritten notes in English, Bengali, and Hindi. Unreadable words are marked [unclear] instead of guessed.',
      runOcr: 'Extract Text Now',
      ocrPlaceholder: 'Extracted text will appear here. You can edit any line before downloading your typed PDF…',
      downloadCleanPdf: 'Download Clean Typed PDF',
      translateTitle: 'AI Document Translator (EN ↔ BN ↔ HI)',
      translateDesc: 'Translate printed or handwritten documents faithfully into English, Bengali, or Hindi with crisp Unicode PDF export.',
      targetLanguage: 'Instant 1-Click Translate',
      toEnglish: 'To English',
      toBangla: 'To Bangla',
      toHindi: 'To Hindi',
      draftSaved: 'Draft auto-saved',
      resetDraft: 'Reset',
      runTranslate: 'Translate Document',
      translatePlaceholder: 'Your translated document will appear here and can be edited freely before exporting…',
      downloadTranslatedPdf: 'Download Translated PDF',
      tableTitle: 'AI Bill / Table to Excel (CSV)',
      tableDesc: 'Convert receipts, ledgers, mark sheets, and tables into an editable grid. Exported with UTF-8 BOM for Microsoft Excel.',
      runTable: 'Extract Table / Bill',
      uploadBillPhoto: 'Upload Bill / Tax Photo',
      extractingBill: 'Extracting items, taxes & totals quickly…',
      rowsDetected: 'rows detected',
      downloadCsv: 'Download Excel (.csv)',
      tableTitleInput: 'Sheet / File Name',
      chatTitle: 'AI Explainer & Chat with Document',
      chatDesc: 'Tap a quick action chip or ask any follow-up question. Replies match your active interface language.',
      chipSummary: 'Summarize',
      chipKeyPoints: 'Key Points & Dates',
      chipStudy: 'Study Notes & Q&A',
      chipTranslate: 'Translate',
      chipLegal: 'Explain Legal/Govt Notice',
      attachContextLabel: 'Attached Context',
      attachImage: 'Document Image',
      attachText: 'Extracted / Pasted Text',
      textContextPlaceholder: 'Paste document text here or run OCR in the first tab to attach it automatically…',
      useOcrText: 'Load OCR Text',
      noContextAttached: 'Attach a document image or text above to ask grounded questions.',
      voiceAskStart: 'Speak your question',
      voiceAskStop: 'Stop listening',
      chatPlaceholder: 'Ask anything about this document…',
      send: 'Send',
      clearChat: 'Clear Chat',
      chatEmpty: 'Attach your image or text above, then pick a quick chip or ask a question below.',
      exportReplyPdf: 'Download PDF',
      sharePdf: 'Share PDF',
      shareReplyPdf: 'Share PDF',
    },
    voice: {
      title: 'Voice to PDF',
      subtitle: 'Dictate naturally in English, Bengali, or Hindi, polish with one tap, and export crisp Unicode PDFs.',
      dictationLang: 'Speaking Language',
      startMic: 'Start Speaking',
      stopMic: 'Stop Listening',
      listening: 'Listening… speak clearly',
      tapToSpeak: 'Tap the microphone to append speech continuously',
      micUnsupported: 'Speech recognition is not supported in this browser. Try Chrome or Edge, or type directly below.',
      micDenied: 'Microphone permission was denied. Please allow mic access in browser settings.',
      polishTitle: 'AI Polish & Format',
      presetLetter: 'Formal Application/Letter',
      presetNotes: 'Clean Study Notes',
      presetInvoice: 'Simple Bill/Invoice',
      polishing: 'Formatting…',
      docTitleLabel: 'Document Title',
      docTitlePlaceholder: 'Voice_Document',
      editorPlaceholder: 'Your spoken words appear here in real time. You can also type or edit directly…',
      wordCount: 'words',
      downloadPdf: 'Download PDF',
      sharePdf: 'Share PDF',
      clearText: 'Clear',
      historyTitle: 'Document Library',
      clearHistory: 'Clear History',
      noHistory: 'Exported PDFs will appear here for quick sharing and tracking.',
      sourceLabels: {
        scan: 'Smart Scan',
        idcard: 'ID Card A4',
        merge: 'Merged PDF',
        split: 'Split PDF',
        compress: 'Compressed PDF',
        ocr: 'AI OCR PDF',
        translate: 'Translated PDF',
        voice: 'Voice PDF',
        edited: 'Edited PDF',
      },
    },
    toasts: {
      pagesAdded: 'Added to scanned pages.',
      appliedToCurrent: 'Filter applied to current page.',
      appliedToAll: 'Enhancement settings applied to all pages.',
      editsReset: 'Page adjustments reset.',
      filterError: 'Could not process this image. Please try another photo.',
      invalidImageFile: 'Unsupported file format. Please choose an image file (JPG, PNG, or WEBP).',
      pdfGenerateError: 'Could not generate the PDF. Please try again.',
      idAdded: 'A4 ID card sheet added to scanner.',
      idDownloaded: 'ID card A4 PDF downloaded.',
      pdfDownloaded: 'PDF downloaded successfully.',
      pdfShared: 'PDF shared successfully.',
      shareFallback: 'Direct share unavailable on this browser — PDF downloaded instead.',
      autoNameDone: 'Suggested smart filename.',
      ocrDone: 'Text extracted successfully.',
      translateDone: 'Document translated successfully.',
      tableDone: 'Table extracted. Click any cell to edit.',
      csvDownloaded: 'Excel CSV (UTF-8 BOM) downloaded.',
      polishDone: 'Text polished and formatted.',
      mergedDone: 'PDFs merged successfully.',
      splitDone: 'Selected pages extracted.',
      jpgsDone: 'Pages converted to JPG.',
      compressedDone: 'PDF compressed successfully.',
      signedDone: 'Signed PDF downloaded successfully.',
      historyCleared: 'Recent history cleared.',
      draftReset: 'Saved draft cleared.',
      copiedText: 'Copied to clipboard.',
      needText: 'Please dictate or type some text first.',
      needImage: 'Please select or upload a document image first.',
      needContext: 'Please attach a document image or paste text context first.',
      selectPdfFirst: 'Please select a PDF file first.',
      needTwoPages: 'Add at least 2 scanned pages to apply to all pages.',
      under200Preset: 'Under 200 KB preset activated for PDF export.',
      apiError: 'AI request failed. Please try again.',
      apiKeyError: 'AI service key issue. Please check Settings > Secrets.',
      quotaError: 'AI rate limit reached. Please wait a moment and try again.',
      pdfReadError: 'Could not read that PDF file. Make sure it is not corrupted or password-locked.',
      examJpgDone: 'Resized JPG downloaded successfully.',
      localDataCleared: 'Local history, drafts, and active scan session have been cleared.',
    },
    settings: {
      title: 'Settings',
      subtitle: 'Privacy policy, terms of use, minimal permissions, and local data controls.',
      backToApp: 'Back',
      footerLink: 'Privacy Policy & Terms',
      sections: {
        legal: 'Privacy Policy & Terms',
        permissions: 'Permissions',
        general: 'Preferences & Data',
      },
      general: {
        languageTitle: 'App Language',
        languageDesc: 'Applies to menus, buttons, permissions info, and legal text.',
        themeTitle: 'Appearance',
        themeDesc: 'Switch between light and dark display themes.',
        lightMode: 'Light',
        darkMode: 'Dark',
        dataTitle: 'Clear & Reset Local Data',
        dataDesc: 'Deletes recent export history names, auto-saved OCR/translation/voice drafts, active scanned pages, AI chat messages, and your current signature from this browser.',
        historyCountLabel: 'History items',
        scannedCountLabel: 'Active scanned pages',
        signatureSavedLabel: 'Session signature',
        savedYes: 'Loaded',
        savedNo: 'None',
        prefsKeptNote: 'Your language and theme choices remain saved. Already downloaded files on your device are not deleted.',
        clearBtn: 'Clear Local Data',
        confirmPrompt: 'Remove all saved history, drafts, scanned pages, and session signature?',
        confirmBtn: 'Yes, Clear Data',
        cancelBtn: 'Cancel',
      },
      permissions: {
        introTitle: 'Minimal, On-Demand Permissions',
        introDesc: 'ClearDoc AI PDF only requests access required for the exact tool you choose to use. No permission is requested in the background.',
        whyLabel: 'Why it is needed',
        fallbackLabel: 'If declined',
        manageLabel: 'How to manage',
        onDemandTag: 'Only when used',
        networkTag: 'For AI tools',
        items: {
          camera: {
            name: 'Camera',
            why: 'Used to capture photos of documents, ID cards, receipts, and handwritten signatures directly inside the app.',
            fallback: 'You can still upload existing photos from your device gallery or file picker.',
            manage: 'Browser address bar lock/site icon → Permissions → Camera (or Phone Settings → Apps → Browser / ClearDoc → Permissions).',
          },
          files: {
            name: 'Files / Photos / Storage',
            why: 'Used only when you pick images or PDFs to import, or when you download/export created PDFs, JPGs, CSV tables, or text files.',
            fallback: 'The app never reads your storage in bulk; without selecting a file, only manual typing and drawing tools remain available.',
            manage: 'Files are chosen through your system picker. Download location can be changed in your browser settings.',
          },
          microphone: {
            name: 'Microphone',
            why: 'Used strictly while you press Start in Voice-to-Text for English, Bengali, or Hindi speech dictation.',
            fallback: 'You can type or paste text directly into the document editor at any time.',
            manage: 'Browser site icon → Permissions → Microphone (or Phone Settings → Apps → Browser / ClearDoc → Microphone).',
          },
          internet: {
            name: 'Internet / Network',
            why: 'Used when you run AI features (Auto Crop detection, OCR / scanned PDF-to-Text, Translation, Bill/Tax CSV, Explainer, Auto-Name, or Signature region assist) and to load app updates.',
            fallback: 'Local scanning filters, manual cropping, straightening, redaction, signature drawing, and PDF tools continue working offline once loaded.',
            manage: 'Controlled through your device Wi-Fi or mobile data settings.',
          },
          clipboard: {
            name: 'Clipboard',
            why: 'Used when you tap Copy Text, Copy Signature (transparent PNG), or Paste Signature.',
            fallback: 'If clipboard image/text access is blocked, transparent signatures download automatically as PNG files and text can be copied manually.',
            manage: 'Browser site icon → Permissions → Clipboard (on some browsers, clipboard works only directly after tapping a button).',
          },
        },
        notUsedTitle: 'Permissions Never Requested',
        notUsedDesc: 'To protect your privacy and stay lightweight across web and app stores, ClearDoc AI PDF does not request or collect any of the following:',
        notUsedList: [
          'Exact or approximate location (GPS)',
          'Contacts or address book',
          'Call logs or phone state',
          'SMS or text messages',
          'Background tracking or ad IDs',
          'Bluetooth, NFC, or motion sensors',
        ],
      },
      legal: {
        lastUpdatedLabel: 'Last updated',
        lastUpdatedDate: 'December 2026',
        privacyTitle: 'Privacy Policy',
        privacyIntro: 'ClearDoc AI PDF Pro is designed with data minimization in mind. You do not need to create an account to use the app.',
        privacyPoints: [
          {
            heading: '1. Content You Choose to Process',
            body: 'We only handle content you actively provide inside a tool: document or signature photos, PDF files, text you type or paste, and audio dictated while Voice-to-Text is actively running. We do not scan your device automatically.',
          },
          {
            heading: '2. On-Device Processing vs. AI Processing',
            body: 'Image filters, brightness/contrast adjustments, manual crop and tilt, privacy redaction, PDF creation, merge, split, compression, PDF-to-JPG, exam photo resizing, and signature canvas drawing/cleanup happen locally in your browser. When you explicitly use an AI feature (Auto Crop, OCR / scanned PDF text extraction, Translation, Bill/Tax CSV, Document Explainer, AI Auto-Name, or Signature region helper), a compressed copy of that selected image or text is sent over HTTPS strictly to generate your requested output.',
          },
          {
            heading: '3. Voice Input',
            body: 'Voice-to-Text relies on your browser’s built-in speech recognition feature and runs only while recording is active. Audio stops immediately when you press Stop or leave the voice tool.',
          },
          {
            heading: '4. No Sale of Personal Data',
            body: 'We do not sell, rent, or trade your personal data or documents to third parties, and we do not embed third-party behavioral advertising trackers.',
          },
          {
            heading: '5. Local Browser Storage & Clearing Data',
            body: 'Only your language and theme settings, lightweight recent export entries (file name, size, page count — never the full PDF file), and unsaved OCR, translation, or voice text drafts are saved locally in your browser. You can clear all saved local data and active session items at any time below or in Preferences & Data.',
          },
        ],
        clearDataInlineBtn: 'Manage or Clear Local Data',
        termsTitle: 'Terms of Use & AI Disclaimer',
        termsIntro: 'By using ClearDoc AI PDF Pro, you agree to use its tools responsibly and in accordance with applicable laws.',
        termsPoints: [
          {
            heading: '1. Lawful Document Usage',
            body: 'You are solely responsible for the documents, images, signatures, and text you process. Only scan, edit, translate, redact, or sign materials you own or have permission to handle. Do not use the app for forgery, fraud, impersonation, or violating any person’s privacy or intellectual property rights.',
          },
          {
            heading: '2. Visual Handwritten Signatures',
            body: 'The Signature feature extracts, cleans, and places a visual image of your handwritten signature onto letters or PDFs. It is not a cryptographic digital signature certificate (such as DSC or Aadhaar eSign) and should not be used where a legally certified electronic certificate is mandatory.',
          },
          {
            heading: '3. Availability & Backups',
            body: 'Because active scan sessions live temporarily in your browser memory, please download or export important PDFs, CSVs, images, or text files before closing or clearing your browser. Offline local tools function once loaded; AI features require an active internet connection.',
          },
        ],
        aiNoticeTitle: 'Important AI Accuracy Disclaimer',
        aiNoticeBody: 'AI-extracted text (OCR), translations, bill/tax CSV extractions, auto-crop framing, file name suggestions, and document explanations are generated automatically and may contain mistakes — especially with faint ink, handwriting, stamps, or blurry photos. Always review and verify results carefully before using them for legal, medical, financial, tax, banking, academic, or official government documents.',
      },
    },
    pdfEditor: {
      buttonLabel: 'Edit PDF',
      quickSub: 'Add text, sign, reorder & merge offline',
      pickerTitle: 'Edit PDF',
      pickerSubtitle: 'Select a PDF from your device or pick a saved PDF directly from your Document Library.',
      chooseDeviceTitle: 'Select PDF from Device',
      chooseDeviceDesc: 'Open any existing .pdf file — editing runs 100% offline on your device.',
      chooseDeviceBtn: 'Choose PDF File',
      librarySectionTitle: 'Pick from Document Library',
      libraryEmpty: 'No saved PDFs in your Document Library yet. Any PDF you create or edit in ClearDoc will appear here.',
      openInEditor: 'Edit',
      loadingDoc: 'Loading PDF pages…',
      saveButton: 'Save Edited PDF',
      savingButton: 'Saving…',
      savedToast: 'Edited PDF exported and saved to Document Library.',
      saveError: 'Could not export the edited PDF. Please try again.',
      loadError: 'Could not open that PDF. Make sure it is not corrupted or password-locked.',
      invalidPdfError: 'Please select a valid .pdf file.',
      fileUnavailable: 'This older PDF entry is not cached locally. Please choose the file from your device.',
      mergedToast: 'PDF pages appended to editor.',
      undo: 'Undo',
      redo: 'Redo',
      tools: {
        editText: 'Edit / Cut Text',
        text: 'Add Text',
        draw: 'Sign / Draw',
        pages: 'Pages',
        merge: 'Merge PDF',
      },
      editTextPanel: {
        selectMode: 'Select Text',
        whiteoutBox: 'Whiteout Box',
        whiteoutBrush: 'Eraser Brush',
        selectHint: 'Tap a word or drag across text to cut or replace it.',
        selectEmptyHint: 'Scanned page — drag with Whiteout Box or Eraser Brush to erase cleanly.',
        whiteoutBoxHint: 'Drag a box over any word or mark to erase it cleanly.',
        whiteoutBrushHint: 'Brush over any area to erase it with the matching page color.',
        cutEraseBtn: 'Cut / Erase',
        editReplaceBtn: 'Edit / Replace',
        brushSize: 'Size',
      },
      textPanel: {
        hint: 'Tap anywhere on the page to place text, or tap Add Text Box.',
        addBtn: 'Add Text Box',
        placeholder: 'Type text to place on PDF…',
        fontSize: 'Size',
        color: 'Color',
        deleteSelected: 'Delete Box',
        dragHint: 'Drag box to move · Drag corners to resize',
        weight: 'Weight',
        normal: 'Normal',
        bold: 'Bold',
        fontStyle: 'Font',
        sans: 'Sans',
        serif: 'Serif',
        mono: 'Mono',
        bgFill: 'Fill',
        bgNone: 'None',
      },
      drawPanel: {
        hint: 'Draw your signature or notes directly on the page below.',
        color: 'Ink',
        strokeSize: 'Stroke',
        thin: 'Thin',
        medium: 'Medium',
        bold: 'Bold',
        undo: 'Undo',
        clearPage: 'Clear Page',
      },
      pagesPanel: {
        title: 'Manage Pages',
        hint: 'Rotate, reorder, or remove pages before saving.',
        rotate: 'Rotate 90°',
        moveEarlier: 'Move Left',
        moveLater: 'Move Right',
        deletePage: 'Delete',
        cannotDeleteLast: 'At least one page is required.',
        doneViewing: 'Back to Page',
      },
      mergePanel: {
        title: 'Merge Another PDF',
        desc: 'Append pages from another PDF file to the end of this document.',
        appendDeviceBtn: 'Append PDF from Device',
        appendLibraryTitle: 'Or append from Document Library',
        noLibraryPdfs: 'No other saved PDFs available in your Document Library.',
        appending: 'Appending PDF…',
        appendBtn: 'Append',
      },
    },
  },

  bn: {
    appName: 'ClearDoc AI PDF Pro',
    appShort: 'ClearDoc',
    tabs: {
      scan: 'ফটো অটো ক্রপ',
      scanShort: 'ক্রপ',
      pdf2text: 'পিডিএফ থেকে টেক্সট',
      pdf2textShort: 'টেক্সট',
      signature: 'স্বাক্ষর',
      signatureShort: 'স্বাক্ষর',
      pdf: 'পিডিএফ স্টুডিও',
      pdfShort: 'পিডিএফ',
      ai: 'এআই স্টুডিও',
      aiShort: 'এআই',
      voice: 'ভয়েস',
      voiceShort: 'ভয়েস',
    },
    theme: {
      light: 'লাইট মোড',
      dark: 'ডার্ক মোড',
      toggleTooltip: 'লাইট বা ডার্ক থিম বদলান',
    },
    viewMode: {
      desktopLabel: 'ডেস্কটপ মোড',
      desktopShort: 'ডেস্কটপ',
      mobileLabel: 'মোবাইল ভিউ',
      switchToDesktop: 'ডেস্কটপ মোড চালু করুন (প্রশস্ত লেআউট)',
      switchToMobile: 'ডেস্কটপ মোড চালু — মোবাইল ভিউতে ফিরতে ট্যাপ করুন',
      desktopEnabledToast: 'ডেস্কটপ মোড চালু হয়েছে — প্রশস্ত ওয়ার্কস্পেস সক্রিয়।',
      mobileEnabledToast: 'মোবাইল ভিউতে পরিবর্তন করা হয়েছে।',
    },
    shareApk: {
      label: 'APK শেয়ার',
      tooltip: 'ClearDoc AI PDF APK শেয়ার করুন',
      copiedToast: 'APK লিংক কপি হয়েছে!',
      sharedToast: 'APK লিংক শেয়ার হয়েছে!',
      copyFailedToast: 'APK লিংক স্বয়ংক্রিয়ভাবে কপি করা যায়নি।',
    },
    shareModal: {
      title: 'পিডিএফ শেয়ার করুন',
      subtitle: 'এই ব্রাউজারে সরাসরি ফাইল শেয়ার সমর্থিত নয়। পিডিএফ ডাউনলোড করুন অথবা WhatsApp / ইমেইলে পাঠাতে শেয়ার লিংক কপি করুন।',
      downloadPdf: 'পিডিএফ ডাউনলোড',
      copyLink: 'শেয়ার লিংক কপি করুন',
      creatingLink: 'লিংক তৈরি হচ্ছে…',
      linkCopied: 'শেয়ারযোগ্য পিডিএফ লিংক কপি হয়েছে!',
      linkCopiedShort: 'লিংক কপি হয়েছে!',
      linkCopyFailed: 'লিংক স্বয়ংক্রিয়ভাবে কপি হয়নি। নিচ থেকে সিলেক্ট করে কপি করুন।',
      linkReadyLabel: 'শেয়ারযোগ্য লিংক',
      localLinkNote: 'অফলাইন মোড — লিংকটি কেবল এই ব্রাউজার সেশনে কাজ করবে। অন্য ডিভাইসে পাঠাতে পিডিএফ ডাউনলোড করুন।',
      fileUnavailable: 'এই পুরোনো ফাইলটি লোকাল ক্যাশিং চালুর আগে সেভ হয়েছিল। শেয়ার করতে পিডিএফটি আবার এক্সপোর্ট করুন।',
    },
    pwa: {
      install: 'অ্যাপ ইনস্টল',
      installIOS: 'ইনস্টল',
      iosTitle: 'iPhone / iPad-এ ইনস্টল করুন',
      iosStep1: 'Safari টুলবারে Share বোতামে ট্যাপ করুন।',
      iosStep2: 'নিচে স্ক্রল করে Add to Home Screen-এ ট্যাপ করুন।',
      close: 'বন্ধ করুন',
      offline: 'অফলাইন মোড — অটো ক্রপ, ফিল্টার, সিগনেচার ও PDF টুল লোকালি চলছে।',
      localOcrFallback: 'ফ্রি লোকাল OCR মোডে (ডিভাইসে) টেক্সট পড়া হচ্ছে।',
      localOcrRunning: 'আপনার ডিভাইসে ফ্রি লোকাল OCR চলছে…',
      localOcrUnavailable: 'অফলাইন OCR চালাতে ভাষা প্যাকটি একবার অনলাইনে লোড হতে হবে। কিছুক্ষণ ইন্টারনেট চালু করে আবার চেষ্টা করুন।',
    },
    common: {
      pages: 'পৃষ্ঠা',
      page: 'পৃষ্ঠা',
      cancel: 'বাতিল',
      apply: 'প্রয়োগ করুন',
      reset: 'রিসেট',
      done: 'সম্পন্ন',
      clear: 'মুছুন',
      delete: 'ডিলিট',
      download: 'ডাউনলোড',
      share: 'শেয়ার',
      preview: 'প্রিভিউ',
      upload: 'আপলোড',
      processing: 'প্রসেস হচ্ছে…',
      copy: 'কপি',
      copied: 'কপি হয়েছে',
      close: 'বন্ধ',
      addRow: 'সারি যোগ করুন',
      addColumn: 'কলাম যোগ করুন',
      save: 'সেভ করুন',
      optional: 'ঐচ্ছিক',
      of: 'এর',
      back: 'ফিরে যান',
      noPagesYet: 'এখনো কোনো স্ক্যান করা পৃষ্ঠা নেই',
      goToScan: 'স্মার্ট স্ক্যান খুলুন',
      privacyNote: 'ডিভাইসেই PDF টুল · কেবল ব্যবহার করলে AI চলে',
    },
    unsavedWarning: 'আপনার অসংরক্ষিত স্ক্যান করা পৃষ্ঠা রয়েছে। পেজ ছেড়ে গেলে সেগুলো মুছে যাবে।',
    pdfToText: {
      title: 'পিডিএফ থেকে টেক্সট',
      subtitle: 'যেকোনো ডিজিটাল বা স্ক্যান করা পিডিএফ আপলোড করে বাংলা, ইংরেজি বা হিন্দিতে স্পষ্ট টেক্সট বের করুন।',
      uploadPdf: 'পিডিএফ আপলোড',
      changePdf: 'অন্য পিডিএফ',
      langHint: 'টেক্সটের ভাষা',
      modeAuto: 'দ্রুত অটো',
      modeAiOcr: 'এআই OCR (স্ক্যান)',
      dropTitle: 'টেক্সট বের করতে একটি পিডিএফ বাছাই করুন',
      dropHint: 'ডিজিটাল পৃষ্ঠার লেখা সাথে সাথে আসবে; স্ক্যান করা পৃষ্ঠা এআই OCR দিয়ে লাইভ স্ট্রিম হবে।',
      readingPageStatus: 'পৃষ্ঠা পড়া হচ্ছে',
      ocrPageStatus: 'এআই OCR স্ক্যান হচ্ছে',
      stop: 'থামান',
      reExtract: 'আবার বের করুন',
      outputLabel: 'উদ্ধার করা টেক্সট',
      copyText: 'টেক্সট কপি',
      downloadTxt: '.txt ডাউনলোড',
      downloadPdf: 'টাইপড PDF',
      pdfDownloadedToast: 'পরিষ্কার টাইপড PDF ডাউনলোড হয়েছে।',
      localOcrBadge: 'লোকাল OCR',
      freeLocalMode: 'লোকাল OCR (ফ্রি)',
      streamingPlaceholder: 'টেক্সট বের করা হচ্ছে…',
      emptyPlaceholder: 'বের করা টেক্সট এখানে দেখা যাবে।',
      emptyPage: 'খালি বা অস্পষ্ট পৃষ্ঠা',
      noTextFound: 'কোনো পাঠযোগ্য লেখা পাওয়া যায়নি। এআই OCR মোড চেষ্টা করুন।',
      doneToast: 'পিডিএফ থেকে টেক্সট বের করা হয়েছে।',
      stoppedToast: 'থামানো হয়েছে। এখন পর্যন্ত আসা টেক্সট নিচে রাখা আছে।',
      copyFailed: 'স্বয়ংক্রিয় কপি হয়নি। অনুগ্রহ করে লেখাটি সিলেক্ট করে কপি করুন।',
      downloadedTxt: 'টেক্সট ফাইল ডাউনলোড হয়েছে।',
    },
    signatureHub: {
      title: 'স্বাক্ষর',
      subtitle: 'ছবি থেকে শুধু স্বচ্ছ কালি আলাদা করুন বা আঁকুন — PNG কপি, পিডিএফ ডাউনলোড বা চিঠিতে বসান।',
      scanPhotoBtn: 'ছবি স্ক্যান (এআই)',
      stepOneTitle: '১. আপনার স্বচ্ছ স্বাক্ষর',
      stepTwoTitle: '২. চিঠি / পিডিএফে বসান',
      emptySigTitle: 'এখনো কোনো স্বাক্ষর সেভ করা নেই',
      emptySigHint: 'কাগজের স্বাক্ষরের ছবি তুলুন বা আপলোড করুন, আঁকুন, অথবা কপি করা PNG পেস্ট করুন।',
      downloadSoloPdf: 'স্বাক্ষর পিডিএফ ডাউনলোড',
      soloPdfDownloaded: 'স্বাক্ষর পিডিএফ ডাউনলোড হয়েছে।',
      adjustPosition: 'বসান ও মাপ ঠিক করুন',
      useScannedTitle: 'স্ক্যান করা পৃষ্ঠায় স্বাক্ষর বসান',
      useScannedHint: 'আপনার বর্তমান স্ক্যান করা ডকুমেন্টে এই স্বচ্ছ স্বাক্ষর বসিয়ে এক্সপোর্ট করুন।',
      openHubBtn: 'স্বাক্ষর খুলুন',
    },
    scan: {
      heroTitle: 'স্ক্যান, পরিষ্কার ও প্রিন্ট-রেডি পিডিএফ তৈরি করুন',
      heroSubtitle: 'ঝাপসা ছবি স্পষ্ট করুন, ব্যক্তিগত তথ্য ঢেকে দিন এবং কয়েক সেকেন্ডেই ডিভাইসে পিডিএফ বানান।',
      captureCamera: 'ক্যামেরা স্ক্যান',
      uploadGallery: 'ছবি আপলোড',
      coreToolsTitle: 'প্রধান টুলস',
      coreAutoCropSub: '১ বা একাধিক ছবি নিন — সাথে সাথে অটো ক্রপ হবে',
      corePdfToTextSub: 'পিডিএফ থেকে লেখা বের করে ১ ট্যাপে কপি করুন',
      coreSignatureSub: 'শুধু কালি পরিষ্কার, কপি, পিডিএফ বা চিঠিতে বসান',
      autoCropping: 'এআই অটো ক্রপ হচ্ছে…',
      autoCroppedToast: 'ডকুমেন্টের ধার অটো ক্রপ হয়েছে।',
      autoCroppedLocalToast: 'ডিভাইসের লোকাল ইঞ্জিন দিয়ে অটো ক্রপ হয়েছে।',
      autoCropToggleLabel: 'অটো ক্রপ',
      autoCropOn: 'চালু',
      autoCropOff: 'বন্ধ',
      autoCropAlreadyClean: 'ছবিটি আগেই ঠিকমতো ফ্রেম করা আছে। চাইলে ম্যানুয়াল ক্রপ করুন।',
      autoCropError: 'অটো ক্রপ কাজ করেনি — সম্পূর্ণ ছবি রাখা হয়েছে। ম্যানুয়াল ক্রপ ব্যবহার করুন।',
      rerunAutoCrop: 'আবার অটো ক্রপ',
      cropResetToast: 'ক্রপ রিসেট করা হয়েছে।',
      autoTextStreaming: 'লেখা বের করা হচ্ছে…',
      extractAgain: 'আবার বের করুন',
      quickActionsTitle: 'দ্রুত কাজ',
      shortcuts: {
        deblur: 'ঝাপসা ছবি ঠিক করুন',
        deblurSub: 'ডিব্লার মোডে খুলবে',
        idCard: 'আইডি কার্ড (সামনে + পেছনে)',
        idCardSub: '১টি A4 পৃষ্ঠায় সাজানো',
        under200: '২০০ KB-এর নিচে পিডিএফ',
        under200Sub: 'সরকারি ও চাকরির পোর্টাল',
        handwriting: 'হাতের লেখা থেকে পিডিএফ',
        handwritingSub: 'বাংলা / ইংরেজি / হিন্দি OCR',
        mergeSplit: 'পিডিএফ মার্জ / স্প্লিট',
        mergeSplitSub: 'পিডিএফ টুলকিট খুলুন',
        voicePdf: 'ভয়েস থেকে পিডিএফ',
        voicePdfSub: '৩ ভাষায় মুখে বলে লিখুন',
      },
      stepCapture: '১. ছবি তুলুন',
      stepEnhance: '২. পরিষ্কার করুন',
      stepExport: '৩. পিডিএফ বানান',
      pageManager: 'স্ক্যান করা পৃষ্ঠা',
      addMore: 'আরো যোগ করুন',
      moveUp: 'উপরে নিন',
      moveDown: 'নিচে নিন',
      rotate90: '৯০° ঘোরান',
      deletePage: 'পৃষ্ঠা মুছুন',
      goExportPdf: 'পিডিএফ তৈরি করুন',
      openInAi: 'এআই স্টুডিওতে নিন',
      studioModes: {
        enhance: 'ফিল্টার ও স্পষ্টতা',
        crop: 'ম্যানুয়াল ক্রপ',
        autoText: 'অটো টেক্সট',
        redact: 'গোপনীয় তথ্য ঢাকুন',
      },
      filters: {
        original: 'অরিজিনাল',
        magic: 'অটো ম্যাজিক স্ক্যান',
        bw: 'প্রো সাদা-কালো',
        crisp: 'ক্রিস্প টেক্সট',
        grayscale: 'গ্রেস্কেল',
        vivid: 'ফটো ভিভিড',
      },
      bwSensitivity: 'লেখার গাঢ়তা / সংবেদনশীলতা',
      bwLighter: 'পরিষ্কার কাগজ',
      bwBolder: 'গাঢ় / হালকা লেখা',
      brightness: 'উজ্জ্বলতা',
      contrast: 'কনট্রাস্ট',
      sharpness: 'তীক্ষ্ণতা (শার্পনেস)',
      holdCompare: 'আসল দেখতে চেপে ধরুন (আগে / পরে)',
      showingOriginal: 'আসল ছবি দেখানো হচ্ছে',
      applyCurrent: 'বর্তমান পৃষ্ঠায় প্রয়োগ',
      applyAll: 'সব পৃষ্ঠায় প্রয়োগ করুন',
      resetEdits: 'রিসেট',
      tiltLabel: 'বাঁকা সোজা করুন',
      cropLeft: 'বাম',
      cropRight: 'ডান',
      cropTop: 'উপর',
      cropBottom: 'নিচ',
      cropHint: 'কোণের হ্যান্ডেল টেনে বা স্লাইডার ব্যবহার করে কাগজটি সুন্দরভাবে ক্রপ করুন।',
      resetCrop: 'ফ্রেম রিসেট',
      redactHint: 'ফোন নম্বর, আইডি নম্বর বা ঠিকানা ঢাকতে ছবির ওপর আঙুল বা মাউস টানুন।',
      redactBlack: 'কালো বক্স',
      redactBlur: 'ব্লার / পিক্সেল',
      undoRedact: 'শেষটি বাতিল',
      clearRedacts: 'সব মুছুন',
      cameraModalTitle: 'ক্যামেরা দিয়ে স্ক্যান',
      takePhoto: 'ছবি তুলুন',
      switchCamera: 'ক্যামেরা বদলান',
      cameraDenied: 'ক্যামেরার অনুমতি পাওয়া যায়নি। এর বদলে "ছবি আপলোড" ব্যবহার করুন।',
      idModal: {
        title: 'আইডি কার্ড (সামনে + পেছনে) → A4 পিডিএফ',
        subtitle: 'দুই দিকের ছবি দিন; একটি প্রিন্ট-রেডি A4 পৃষ্ঠার মাঝখানে সাজিয়ে পিডিএফ তৈরি হবে।',
        frontLabel: 'সামনের দিক',
        backLabel: 'পেছনের দিক',
        uploadFront: 'সামনের ছবি দিন',
        uploadBack: 'পেছনের ছবি দিন',
        addToPages: 'স্ক্যানারে যোগ করুন',
        downloadA4: 'A4 পিডিএফ ডাউনলোড',
        needBoth: 'অনুগ্রহ করে সামনে ও পেছনের দুটি ছবিই আপলোড করুন।',
        cutGuide: 'কাটার জন্য হালকা দাগ রাখুন',
      },
      deblurModeActive: 'ডিব্লার মোড চালু — ঝাপসা ছবি তুলুন বা আপলোড করুন।',
      emptyTitle: 'প্রথম পৃষ্ঠা স্ক্যান করতে প্রস্তুত',
      emptyBody: 'ক্যামেরা দিয়ে ছবি তুলুন বা গ্যালারি থেকে এক বা একাধিক ছবি বেছে নিন।',
    },
    pdf: {
      subCreate: 'পিডিএফ তৈরি',
      subToolkit: 'পুরোনো পিডিএফ এডিট',
      subResizer: 'ফটো ও স্বাক্ষর রিসাইজার',
      fileName: 'ফাইলের নাম',
      fileNamePlaceholder: 'ClearDoc_Document',
      aiAutoName: 'এআই অটো-নাম',
      autoNaming: 'নাম খুঁজছে…',
      layoutTitle: 'পৃষ্ঠার সেটিংস',
      pageSize: 'পৃষ্ঠার মাপ',
      sizeA4: 'A4',
      sizeLetter: 'Letter',
      sizeFit: 'ছবির মাপে',
      orientation: 'দিকনির্দেশনা',
      portrait: 'লম্বালম্বি',
      landscape: 'আড়াআড়ি',
      margins: 'মার্জিন',
      marginNone: 'নেই',
      marginSmall: 'অল্প',
      marginNormal: 'স্বাভাবিক',
      pageNumbers: 'পৃষ্ঠা নম্বর (Page 1 of N)',
      compressTitle: 'নির্দিষ্ট KB কম্প্রেসর',
      originalSize: 'আসল মাপ',
      under500: '৫০০ KB-এর নিচে',
      under200: '২০০ KB-এর নিচে',
      under100: '১০০ KB-এর নিচে',
      estimatedSize: 'আনুমানিক সাইজ',
      calculating: 'হিসাব হচ্ছে…',
      securityTitle: 'পাসওয়ার্ড, স্ট্যাম্প ও স্বাক্ষর',
      passwordLabel: 'পিডিএফ পাসওয়ার্ড লক',
      passwordPlaceholder: 'পাসওয়ার্ড না চাইলে খালি রাখুন',
      stampLabel: 'দ্রুত স্ট্যাম্প (আজকের তারিখসহ)',
      stampNone: 'নেই',
      watermarkLabel: 'কোণাকুণি ওয়াটারমার্ক লেখা',
      watermarkPlaceholder: 'যেমন: DRAFT বা শুধুমাত্র অফিসের জন্য',
      signatureLabel: 'ডিজিটাল স্বাক্ষর (যেকোনো পৃষ্ঠায় বসান)',
      drawSignature: 'স্বাক্ষর আঁকুন / স্ক্যান',
      changeSignature: 'নতুন স্বাক্ষর',
      removeSignature: 'সরান',
      signatureModalTitle: 'আপনার স্বাক্ষর যুক্ত করুন',
      signatureHint: 'নিচে আঙুল বা মাউস দিয়ে আপনার স্বাক্ষর দিন।',
      signatureDrawTab: 'আঁকুন',
      signatureUploadTab: 'কাগজ / ছবি থেকে স্ক্যান',
      signatureUploadHint: 'কাগজে করা স্বাক্ষরের ছবি তুলুন বা আপলোড করুন। হালকা বা জুম করা ছবিও পরিষ্কার ও গাঢ় করে ব্যাকগ্রাউন্ড স্বচ্ছ করা হবে।',
      signatureTakePhoto: 'ক্যামেরা',
      signatureChoosePhoto: 'ছবি আপলোড করুন',
      signatureChangePhoto: 'অন্য ছবি',
      signatureInkThreshold: 'কালির গাঢ়তা / ক্লিনআপ',
      signatureCleanerBg: 'পরিষ্কার কাগজ',
      signatureDarkerInk: 'গাঢ় / হালকা কালি',
      signatureInkColor: 'কালির রঙ',
      signatureToneOriginal: 'আসল',
      signatureToneBlack: 'কালো',
      signatureToneBlue: 'নীল',
      signatureCropArea: 'ক্রপ করুন',
      sigAiDetecting: 'এআই স্বাক্ষরের কালি শনাক্ত করছে…',
      sigAiApplied: 'এআই শুধু স্বাক্ষরের কালি আলাদা করেছে — ব্যাকগ্রাউন্ড স্বচ্ছ ও সেটিংস ঠিক করা হয়েছে।',
      sigAiNotFound: 'স্বয়ংক্রিয়ভাবে স্পষ্ট স্বাক্ষর পাওয়া যায়নি। ক্রপ করে ম্যানুয়ালি ঠিক করুন।',
      sigAiError: 'এই মুহূর্তে এআই শনাক্তকরণ কাজ করেনি। ক্রপ বা গাঢ়তা স্লাইডার ব্যবহার করুন।',
      sigAiAutoExtract: 'এআই শনাক্ত',
      sigRemoveLines: 'খাতার দাগ / বর্ডার লাইন সরান',
      sigCopyPng: 'স্বাক্ষর কপি করুন (স্বচ্ছ PNG)',
      sigCopyShort: 'কপি PNG',
      sigCopiedPng: 'স্বচ্ছ PNG হিসেবে কপি হয়েছে!',
      sigCopiedFallback: 'ক্লিপবোর্ড ব্লক থাকায় PNG ডাউনলোড হয়েছে।',
      sigPasteButton: 'পেস্ট PNG',
      sigPastedOk: 'ক্লিপবোর্ড থেকে স্বাক্ষর পেস্ট হয়েছে।',
      sigPasteEmpty: 'ক্লিপবোর্ডে কোনো ছবি পাওয়া যায়নি (বা ব্রাউজার অনুমতি দেয়নি)।',
      sigSaveAndPlace: 'সেভ ও বসান',
      saveSignature: 'স্বাক্ষর সেভ করুন',
      sigPlaceButton: 'চিঠি / পিডিএফে বসান',
      sigPlaceTitle: 'স্বাক্ষর বসান ও ছোট-বড় করুন',
      sigPlaceHint: 'স্বাক্ষরটি টেনে নিন অথবা চিঠির স্বাক্ষরের লাইনে সরাসরি ট্যাপ করুন।',
      sigPositionLabel: 'দ্রুত অবস্থান',
      sigPosBottomLeft: 'নিচে বামে',
      sigPosBottomCenter: 'নিচে মাঝে',
      sigPosBottomRight: 'নিচে ডানে',
      sigPosCustom: 'কাস্টম অবস্থান',
      sigSizeLabel: 'স্বাক্ষরের মাপ',
      sigTargetPageLabel: 'কোন পৃষ্ঠায় বসবে',
      sigPageLast: 'শেষ পৃষ্ঠা',
      sigPageFirst: 'প্রথম পৃষ্ঠা',
      sigPageAll: 'সব পৃষ্ঠায়',
      sigPageSpecific: 'নির্দিষ্ট পৃষ্ঠা',
      qrLabel: 'QR কোড যুক্ত করুন (শেষ পৃষ্ঠার নিচে বামদিকে)',
      qrPlaceholder: 'UPI আইডি (যেমন name@upi) বা ওয়েবসাইট লিংক দিন',
      qrRemove: 'সরান',
      qrHintUpi: 'UPI আইডি শনাক্ত হয়েছে — স্ক্যান-টু-পে QR তৈরি হয়েছে।',
      qrHintUrl: 'স্ক্যানযোগ্য লিংক QR কোড তৈরি হয়েছে।',
      qrCaptionUpi: 'SCAN TO PAY',
      qrCaptionLink: 'SCAN QR',
      previewPdf: 'প্রিভিউ দেখুন',
      downloadPdf: 'পিডিএফ ডাউনলোড',
      sharePdf: 'শেয়ার করুন',
      exportPdf: 'PDF এক্সপোর্ট',
      exportSharePdf: 'এক্সপোর্ট ও শেয়ার PDF',
      exportMenu: {
        title: 'এক্সপোর্ট অপশন',
        download: 'ডাউনলোড PDF',
        saving: 'সেভ হচ্ছে...',
        whatsapp: 'WhatsApp',
        opening: 'খোলা হচ্ছে...',
        moreShare: 'অন্যান্য শেয়ার',
        sharing: 'শেয়ার হচ্ছে...',
        print: 'প্রিন্ট PDF',
        preparing: 'তৈরি হচ্ছে...',
        whatsappFallbackHint: 'পিডিএফ আপনার ডিভাইসে সেভ হয়েছে। পাঠাতে WhatsApp খুলুন:',
        openWhatsapp: 'WhatsApp খুলুন',
      },
      previewTitle: 'পিডিএফ প্রিভিউ',
      buildingPdf: 'পিডিএফ তৈরি হচ্ছে…',
      emptyCreateTitle: 'পিডিএফ বানাতে প্রথমে ছবি যোগ করুন',
      emptyCreateBody: 'স্মার্ট স্ক্যান ট্যাবে ছবি তুলুন/আপলোড করুন, অথবা "পুরোনো পিডিএফ এডিট" খুলুন।',
      toolkit: {
        mergeTitle: 'পিডিএফ মার্জ (জোড়া দিন)',
        mergeDesc: '২টি বা তার বেশি পিডিএফ আপলোড করে সাজিয়ে একটি ফাইলে যুক্ত করুন।',
        selectPdfs: 'পিডিএফ যোগ করুন',
        mergeNow: 'মার্জ ও ডাউনলোড',
        needTwoPdfs: 'মার্জ করতে কমপক্ষে ২টি পিডিএফ ফাইল দিন।',
        splitTitle: 'পিডিএফ স্প্লিট / পৃষ্ঠা আলাদা',
        splitDesc: 'নির্দিষ্ট পৃষ্ঠা নম্বর লিখুন (যেমন: 1-3, 5) এবং আলাদা পিডিএফ ডাউনলোড করুন।',
        selectOnePdf: 'পিডিএফ বাছাই করুন',
        totalPages: 'মোট পৃষ্ঠা',
        pageRangeLabel: 'পৃষ্ঠার রেঞ্জ',
        pageRangePlaceholder: 'যেমন: 1-3, 5',
        invalidRange: 'মোট পৃষ্ঠার মধ্যে সঠিক নম্বর দিন।',
        extractNow: 'আলাদা ও ডাউনলোড',
        toJpgTitle: 'পিডিএফ থেকে JPG ছবি',
        toJpgDesc: 'পিডিএফ-এর প্রতিটি পৃষ্ঠা পরিষ্কার JPG ছবিতে রূপান্তর করে ডাউনলোড করুন।',
        convertToJpg: 'JPG-তে রূপান্তর করুন',
        downloadJpg: 'JPG সেভ',
        downloadAllJpgs: 'সব JPG ডাউনলোড',
        compressTitle: 'পুরোনো পিডিএফ কম্প্রেস',
        compressDesc: 'যেকোনো পিডিএফ-এর সাইজ কমিয়ে নির্দিষ্ট KB সীমার নিচে আনুন।',
        targetSize: 'টার্গেট সাইজ',
        compressNow: 'কম্প্রেস ও ডাউনলোড',
        originalLabel: 'আগে',
        resultLabel: 'পরে',
        renderingPage: 'পৃষ্ঠা প্রসেস হচ্ছে',
        optimizingPdf: 'পিডিএফ সাইজ অপ্টিমাইজ হচ্ছে…',
        signTitle: 'চিঠি / পিডিএফে স্বাক্ষর বসান',
        signDesc: 'যেকোনো পিডিএফ বা চিঠির ছবি (JPG/PNG) বাছাই করুন, স্বচ্ছ স্বাক্ষর পেস্ট বা স্ক্যান করে লাইনের ওপর বসান ও এক্সপোর্ট করুন।',
        selectPdfOrLetter: 'পিডিএফ বা চিঠির ছবি বাছাই করুন',
        invalidPdfOrLetter: 'অনুগ্রহ করে সঠিক পিডিএফ বা ছবি (JPG, PNG, WebP) বাছাই করুন।',
        signNow: 'স্বাক্ষরসহ ডাউনলোড',
        needSignature: 'প্রথমে আপনার স্বাক্ষর আঁকুন বা স্ক্যান করুন।',
      },
      resizer: {
        title: 'সরকারি পরীক্ষার ফটো ও স্বাক্ষর রিসাইজার',
        desc: 'পাসপোর্ট ছবি বা স্বাক্ষর আপলোড করুন — স্বয়ংক্রিয়ভাবে ক্রপ, সঠিক মাপে রিসাইজ এবং নির্দিষ্ট KB সীমার নিচে JPG তৈরি হবে।',
        presetLabel: 'প্রিসেট বাছাই করুন',
        passportLabel: 'পাসপোর্ট ফটো: 3.5×4.5cm, ৫০KB-এর নিচে',
        signatureLabel: 'স্বাক্ষর: 3.5×1.5cm, ২০KB-এর নিচে',
        uploadPrompt: 'ছবি বা স্বাক্ষর আপলোড করুন (JPG / PNG)',
        changePhoto: 'অন্য ছবি বাছাই করুন',
        dimensionsLabel: 'আউটপুট পিক্সেল',
        printSizeLabel: 'প্রিন্ট মাপ',
        originalLabel: 'আসল সাইজ',
        outputLabel: 'তৈরি JPG',
        underLimit: 'সীমার নিচে রয়েছে',
        autoCropNotePassport: 'মাথা নিরাপদ রেখে স্বয়ংক্রিয়ভাবে 3.5×4.5 cm অনুপাতে ক্রপ করা হয়েছে।',
        autoCropNoteSignature: 'অতিরিক্ত সাদা অংশ ছেঁটে 3.5×1.5 cm ফ্রেমের মাঝখানে বসানো হয়েছে।',
        downloadJpg: 'JPG ডাউনলোড করুন',
        emptyPreview: 'ক্রপ করা ছবির প্রিভিউ এখানে দেখা যাবে।',
      },
    },
    ai: {
      title: 'এআই সুপার স্টুডিও',
      subtitle: 'ঝাপসা লেখা উদ্ধার, হাতের লেখা টাইপ, বাংলা/ইংরেজি/হিন্দি অনুবাদ, বিল থেকে Excel এবং ডকুমেন্ট চ্যাট।',
      sourceTitle: 'ডকুমেন্ট ছবি',
      fromScanned: 'স্ক্যান করা পৃষ্ঠা থেকে',
      uploadFresh: 'নতুন ছবি আপলোড',
      noSourceTitle: 'বিশ্লেষণের জন্য একটি ছবি বাছাই করুন',
      noSourceBody: 'উপর থেকে আপনার স্ক্যান করা পৃষ্ঠা নিন অথবা নতুন ছবি আপলোড করুন।',
      tools: {
        ocr: 'ব্লার ও OCR',
        translate: 'অনুবাদক',
        table: 'বিল / টেবিল CSV',
        chat: 'ব্যাখ্যা ও চ্যাট',
      },
      ocrTitle: 'এআই ব্লার রিবিল্ড ও হাতের লেখা থেকে পিডিএফ',
      ocrDesc: 'বাংলা, ইংরেজি ও হিন্দির ঝাপসা ছাপা বা হাতের লেখা নির্ভুলভাবে পড়ে। অস্পষ্ট অংশ আন্দাজ না করে [অস্পষ্ট] লিখে দেয়।',
      runOcr: 'লেখা বের করুন',
      ocrPlaceholder: 'বের করা লেখা এখানে দেখাবে। পিডিএফ ডাউনলোডের আগে যেকোনো অংশ এডিট করতে পারবেন…',
      downloadCleanPdf: 'পরিষ্কার টাইপড পিডিএফ ডাউনলোড',
      translateTitle: 'এআই ডকুমেন্ট অনুবাদক (EN ↔ BN ↔ HI)',
      translateDesc: 'ছাপা বা হাতের লেখার ডকুমেন্ট সহজেই ইংরেজি, বাংলা বা হিন্দিতে অনুবাদ করে ঝকঝকে পিডিএফ বানান।',
      targetLanguage: '১-ক্লিকে অনুবাদ করুন',
      toEnglish: 'ইংরেজিতে',
      toBangla: 'বাংলায়',
      toHindi: 'হিন্দিতে',
      draftSaved: 'ড্রাফট অটো-সেভড',
      resetDraft: 'রিসেট',
      runTranslate: 'অনুবাদ করুন',
      translatePlaceholder: 'অনুবাদিত লেখা এখানে দেখাবে। ডাউনলোডের আগে সংশোধন করতে পারবেন…',
      downloadTranslatedPdf: 'অনুবাদিত পিডিএফ ডাউনলোড',
      tableTitle: 'এআই বিল / টেবিল থেকে Excel (CSV)',
      tableDesc: 'রসিদ, খাতা, মার্কশিট বা টেবিল এডিটেবল ঘরে সাজিয়ে নিন। বাংলা যেন Excel-এ না ভাঙে তাই UTF-8 BOM যুক্ত থাকে।',
      runTable: 'টেবিল / বিল বের করুন',
      uploadBillPhoto: 'বিল / ট্যাক্স ছবি আপলোড',
      extractingBill: 'আইটেম, ট্যাক্স ও মোট হিসাব দ্রুত বের করা হচ্ছে…',
      rowsDetected: 'টি সারি পাওয়া গেছে',
      downloadCsv: 'Excel (.csv) ডাউনলোড',
      tableTitleInput: 'শিট / ফাইলের নাম',
      chatTitle: 'এআই ব্যাখ্যা ও ডকুমেন্ট চ্যাট',
      chatDesc: 'দ্রুত অপশনে ট্যাপ করুন বা আপনার প্রশ্ন লিখুন। উত্তর আপনার নির্বাচিত ভাষাতেই পাবেন।',
      chipSummary: 'সারসংক্ষেপ',
      chipKeyPoints: 'মূল পয়েন্ট ও তারিখ',
      chipStudy: 'পড়ার নোট ও প্রশ্নোত্তর',
      chipTranslate: 'অনুবাদ',
      chipLegal: 'আইনি / সরকারি নোটিশ ব্যাখ্যা',
      attachContextLabel: 'সংযুক্ত ডকুমেন্ট',
      attachImage: 'ডকুমেন্ট ছবি',
      attachText: 'এক্সট্রাক্ট / পেস্ট করা টেক্সট',
      textContextPlaceholder: 'এখানে ডকুমেন্টের লেখা পেস্ট করুন অথবা OCR ট্যাব থেকে লোড করুন…',
      useOcrText: 'OCR লেখা নিন',
      noContextAttached: 'সঠিক উত্তরের জন্য উপরে একটি ডকুমেন্ট ছবি বা লেখা যুক্ত করুন।',
      voiceAskStart: 'মুখে প্রশ্ন করুন',
      voiceAskStop: 'শোনা থামান',
      chatPlaceholder: 'এই ডকুমেন্ট সম্পর্কে প্রশ্ন লিখুন…',
      send: 'পাঠান',
      clearChat: 'চ্যাট মুছুন',
      chatEmpty: 'উপরে ছবি বা লেখা যুক্ত করুন, তারপর নিচের দ্রুত বাটন চাপুন বা প্রশ্ন করুন।',
      exportReplyPdf: 'পিডিএফ ডাউনলোড',
      sharePdf: 'পিডিএফ শেয়ার',
      shareReplyPdf: 'শেয়ার PDF',
    },
    voice: {
      title: 'ভয়েস থেকে পিডিএফ',
      subtitle: 'বাংলা, ইংরেজি বা হিন্দিতে মুখে বলুন, এক ট্যাপে সুন্দরভাবে সাজিয়ে পরিষ্কার পিডিএফ ডাউনলোড করুন।',
      dictationLang: 'কথা বলার ভাষা',
      startMic: 'বলা শুরু করুন',
      stopMic: 'থামুন',
      listening: 'শোনা হচ্ছে… স্পষ্ট করে বলুন',
      tapToSpeak: 'মাইকে ট্যাপ করলে বলা লেখা নিচে যুক্ত হতে থাকবে',
      micUnsupported: 'এই ব্রাউজারে ভয়েস টাইপিং কাজ করছে না। Chrome বা Edge ব্যবহার করুন, অথবা নিচে সরাসরি লিখুন।',
      micDenied: 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে মাইক চালু করুন।',
      polishTitle: 'এআই পলিশ ও ফরম্যাট',
      presetLetter: 'অফিশিয়াল আবেদনপত্র / চিঠি',
      presetNotes: 'পরিষ্কার পড়ার নোট',
      presetInvoice: 'সাধারণ বিল / ইনভয়েস',
      polishing: 'সাজানো হচ্ছে…',
      docTitleLabel: 'ডকুমেন্টের শিরোনাম',
      docTitlePlaceholder: 'Voice_Document',
      editorPlaceholder: 'আপনি যা বলবেন তা এখানে সাথে সাথে লেখা হবে। চাইলে নিজেও এডিট করতে পারবেন…',
      wordCount: 'শব্দ',
      downloadPdf: 'পিডিএফ ডাউনলোড',
      sharePdf: 'শেয়ার করুন',
      clearText: 'মুছুন',
      historyTitle: 'ডকুমেন্ট লাইব্রেরি',
      clearHistory: 'হিস্ট্রি মুছুন',
      noHistory: 'আপনি যে পিডিএফগুলো তৈরি করবেন তা দ্রুত শেয়ার ও দেখার জন্য এখানে থাকবে।',
      sourceLabels: {
        scan: 'স্মার্ট স্ক্যান',
        idcard: 'আইডি কার্ড A4',
        merge: 'মার্জ পিডিএফ',
        split: 'স্প্লিট পিডিএফ',
        compress: 'কম্প্রেস পিডিএফ',
        ocr: 'এআই OCR পিডিএফ',
        translate: 'অনুবাদ পিডিএফ',
        voice: 'ভয়েস পিডিএফ',
        edited: 'এডিট পিডিএফ',
      },
    },
    toasts: {
      pagesAdded: 'স্ক্যান করা পৃষ্ঠায় যুক্ত হয়েছে।',
      appliedToCurrent: 'বর্তমান পৃষ্ঠায় ফিল্টার প্রয়োগ হয়েছে।',
      appliedToAll: 'সব পৃষ্ঠায় একই ফিল্টার প্রয়োগ হয়েছে।',
      editsReset: 'পৃষ্ঠার পরিবর্তন রিসেট হয়েছে।',
      filterError: 'এই ছবিটি প্রসেস করা যায়নি। অনুগ্রহ করে অন্য ছবি চেষ্টা করুন।',
      invalidImageFile: 'এই ফাইল ফরম্যাটটি সমর্থিত নয়। অনুগ্রহ করে একটি ছবি (JPG, PNG বা WEBP) বাছাই করুন।',
      pdfGenerateError: 'পিডিএফ তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      idAdded: 'A4 আইডি কার্ড পৃষ্ঠা স্ক্যানারে যুক্ত হয়েছে।',
      idDownloaded: 'আইডি কার্ড A4 পিডিএফ ডাউনলোড হয়েছে।',
      pdfDownloaded: 'পিডিএফ সফলভাবে ডাউনলোড হয়েছে।',
      pdfShared: 'পিডিএফ শেয়ার হয়েছে।',
      shareFallback: 'এই ব্রাউজারে সরাসরি শেয়ার নেই — পিডিএফ ডাউনলোড করা হয়েছে।',
      autoNameDone: 'স্মার্ট ফাইলের নাম তৈরি হয়েছে।',
      ocrDone: 'লেখা সফলভাবে উদ্ধার হয়েছে।',
      translateDone: 'অনুবাদ সম্পন্ন হয়েছে।',
      tableDone: 'টেবিল তৈরি হয়েছে। যেকোনো ঘরে ক্লিক করে এডিট করুন।',
      csvDownloaded: 'Excel CSV (UTF-8 BOM) ডাউনলোড হয়েছে।',
      polishDone: 'লেখা সুন্দরভাবে সাজানো হয়েছে।',
      mergedDone: 'পিডিএফ একসাথে যুক্ত হয়েছে।',
      splitDone: 'নির্বাচিত পৃষ্ঠাগুলো আলাদা হয়েছে।',
      jpgsDone: 'সব পৃষ্ঠা JPG ছবিতে রূপান্তর হয়েছে।',
      compressedDone: 'পিডিএফ সফলভাবে কম্প্রেস হয়েছে।',
      signedDone: 'স্বাক্ষরসহ পিডিএফ ডাউনলোড হয়েছে।',
      historyCleared: 'হিস্ট্রি মুছে ফেলা হয়েছে।',
      draftReset: 'সেভ করা ড্রাফট মুছে ফেলা হয়েছে।',
      copiedText: 'ক্লিপবোর্ডে কপি হয়েছে।',
      needText: 'প্রথমে কিছু বলুন বা লিখুন।',
      needImage: 'প্রথমে একটি ডকুমেন্ট ছবি বাছাই করুন।',
      needContext: 'প্রথমে একটি ডকুমেন্ট ছবি বা টেক্সট যুক্ত করুন।',
      selectPdfFirst: 'অনুগ্রহ করে প্রথমে একটি পিডিএফ ফাইল নির্বাচন করুন।',
      needTwoPages: 'সব পৃষ্ঠায় প্রয়োগ করতে কমপক্ষে ২টি পৃষ্ঠা যোগ করুন।',
      under200Preset: '২০০ KB-এর নিচে পিডিএফ সেটিং চালু হয়েছে।',
      apiError: 'এআই অনুরোধ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।',
      apiKeyError: 'এআই কী সমস্যার কারণে কাজ করেনি। Settings > Secrets দেখুন।',
      quotaError: 'অনুরোধের সীমা পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      pdfReadError: 'পিডিএফ ফাইলটি পড়া যায়নি। ফাইলটি পাসওয়ার্ড-লক বা নষ্ট কি না দেখুন।',
      examJpgDone: 'রিসাইজ করা JPG সফলভাবে ডাউনলোড হয়েছে।',
      localDataCleared: 'লোকাল হিস্ট্রি, ড্রাফট এবং বর্তমান স্ক্যান সেশন মুছে ফেলা হয়েছে।',
    },
    settings: {
      title: 'সেটিংস',
      subtitle: 'গোপনীয়তা নীতি, ব্যবহারের শর্তাবলী, ন্যূনতম পারমিশন এবং লোকাল ডেটা নিয়ন্ত্রণ।',
      backToApp: 'ফিরে যান',
      footerLink: 'গোপনীয়তা নীতি ও শর্তাবলী',
      sections: {
        legal: 'গোপনীয়তা নীতি ও শর্তাবলী',
        permissions: 'পারমিশন',
        general: 'পছন্দ ও ডেটা',
      },
      general: {
        languageTitle: 'অ্যাপের ভাষা',
        languageDesc: 'মেনু, বাটন, পারমিশনের বিবরণ ও নীতিমালার ভাষা পরিবর্তন করুন।',
        themeTitle: 'থিম',
        themeDesc: 'হালকা (Light) অথবা গাঢ় (Dark) ডিসপ্লে মোড বেছে নিন।',
        lightMode: 'লাইট',
        darkMode: 'ডার্ক',
        dataTitle: 'লোকাল ডেটা মুছুন ও রিসেট করুন',
        dataDesc: 'এই ব্রাউজারে সেভ থাকা সাম্প্রতিক এক্সপোর্ট হিস্ট্রির তালিকা, অটো-সেভড OCR/অনুবাদ/ভয়েস ড্রাফট, বর্তমান স্ক্যান করা পেজ, AI চ্যাট এবং সেশনের সিগনেচার মুছে যাবে।',
        historyCountLabel: 'হিস্ট্রি আইটেম',
        scannedCountLabel: 'বর্তমান স্ক্যান পেজ',
        signatureSavedLabel: 'সেশন সিগনেচার',
        savedYes: 'রয়েছে',
        savedNo: 'নেই',
        prefsKeptNote: 'আপনার ভাষা ও থিমের পছন্দ সংরক্ষিত থাকবে। ডিভাইসে আগে থেকে ডাউনলোড করা ফাইল মুছবে না।',
        clearBtn: 'লোকাল ডেটা মুছুন',
        confirmPrompt: 'সব হিস্ট্রি, ড্রাফট, স্ক্যান করা পেজ ও সেশনের সিগনেচার কি মুছে ফেলতে চান?',
        confirmBtn: 'হ্যাঁ, মুছে ফেলুন',
        cancelBtn: 'বাতিল',
      },
      permissions: {
        introTitle: 'ন্যূনতম ও প্রয়োজনে পারমিশন',
        introDesc: 'ClearDoc AI PDF কেবল সেই পারমিশনগুলোই চায় যা আপনার ব্যবহৃত নির্দিষ্ট টুলের জন্য সত্যিই প্রয়োজন। ব্যাকগ্রাউন্ডে কোনো পারমিশন চাওয়া হয় না।',
        whyLabel: 'কেন প্রয়োজন',
        fallbackLabel: 'অনুমতি না দিলে',
        manageLabel: 'কীভাবে পরিবর্তন করবেন',
        onDemandTag: 'কেবল ব্যবহারের সময়',
        networkTag: 'AI টুলের জন্য',
        items: {
          camera: {
            name: 'ক্যামেরা',
            why: 'অ্যাপের ভেতর থেকে সরাসরি ডকুমেন্ট, আইডি কার্ড, রসিদ এবং হাতের লেখা সিগনেচারের ছবি তুলতে ব্যবহৃত হয়।',
            fallback: 'ক্যামেরা ছাড়াও আপনি গ্যালারি বা ফাইল পিকার থেকে আগে তোলা ছবি আপলোড করতে পারবেন।',
            manage: 'ব্রাউজারের অ্যাড্রেস বারের লক/সাইট আইকন → Permissions → Camera (অথবা ফোনের Settings → Apps → Browser / ClearDoc → Permissions)।',
          },
          files: {
            name: 'ফাইল / ফটো / স্টোরেজ',
            why: 'কেবল আপনি যখন ছবি বা PDF সিলেক্ট করেন অথবা তৈরি করা PDF, JPG, CSV বা টেক্সট ফাইল ডাউনলোড/সেভ করেন তখনই ব্যবহৃত হয়।',
            fallback: 'অ্যাপ নিজে থেকে কখনোই স্টোরেজ স্ক্যান করে না; ফাইল না বেছে নিলেও ম্যানুয়াল টাইপিং ও ড্রয়িং টুল ব্যবহার করা যাবে।',
            manage: 'আপনার ডিভাইসের স্ট্যান্ডার্ড ফাইল পিকারের মাধ্যমে ফাইল নির্বাচন হয়। ডাউনলোড ফোল্ডার ব্রাউজার সেটিংস থেকে পরিবর্তন করা যায়।',
          },
          microphone: {
            name: 'মাইক্রোফোন',
            why: 'কেবল ভয়েস-টু-টেক্সট টুলে Start বাটনে চাপ দিলে বাংলা, ইংরেজি বা হিন্দি কথা লেখায় রূপান্তর করতে ব্যবহৃত হয়।',
            fallback: 'আপনি যেকোনো সময় সরাসরি এডিটরে টাইপ বা পেস্ট করে লেখা তৈরি করতে পারবেন।',
            manage: 'ব্রাউজারের সাইট আইকন → Permissions → Microphone (অথবা ফোনের Settings → Apps → Browser / ClearDoc → Microphone)।',
          },
          internet: {
            name: 'ইন্টারনেট / নেটওয়ার্ক',
            why: 'AI ফিচারগুলো (অটো ক্রপ, OCR / স্ক্যান করা PDF থেকে টেক্সট, অনুবাদ, বিল/ট্যাক্স CSV, ডকুমেন্ট এক্সপ্লেইনার, অটো-নাম, সিগনেচার এরিয়া সাহায্য) চালাতে এবং অ্যাপ আপডেটের জন্য প্রয়োজন।',
            fallback: 'অ্যাপ লোড হওয়ার পর লোকাল ফিল্টার, ম্যানুয়াল ক্রপ, সোজা করা, প্রাইভেসি রিড্যাক্ট, সিগনেচার ড্রয়িং ও PDF টুল অফলাইনেও কাজ করে।',
            manage: 'ফোন বা কম্পিউটারের Wi-Fi অথবা মোবাইল ডেটা সেটিংস থেকে নিয়ন্ত্রণ করা যায়।',
          },
          clipboard: {
            name: 'ক্লিপবোর্ড',
            why: 'Copy Text, Copy Signature (স্বচ্ছ PNG) অথবা Paste Signature বাটনে চাপলে ব্যবহার করা হয়।',
            fallback: 'ব্রাউজার ক্লিপবোর্ড ব্লক করলে স্বচ্ছ সিগনেচার স্বয়ংক্রিয়ভাবে PNG ফাইল হিসেবে ডাউনলোড হবে এবং টেক্সট ম্যানুয়ালি সিলেক্ট করে কপি করা যাবে।',
            manage: 'ব্রাউজারের সাইট আইকন → Permissions → Clipboard থেকে নিয়ন্ত্রণ করুন।',
          },
        },
        notUsedTitle: 'যেসব পারমিশন কখনোই চাওয়া হয় না',
        notUsedDesc: 'আপনার গোপনীয়তা রক্ষা এবং ওয়েব ও প্লে স্টোর বান্ধব রাখতে এই অ্যাপ নিচের কোনো পারমিশন চায় না বা ব্যবহার করে না:',
        notUsedList: [
          'সঠিক বা আনুমানিক লোকেশন (GPS)',
          'কন্টাক্ট বা ফোনবুক',
          'কল লগ বা ফোনের তথ্য',
          'SMS বা মেসেজ',
          'ব্যাকগ্রাউন্ড ট্র্যাকিং বা অ্যাড আইডি',
          'ব্লুটুথ, NFC বা মোশন সেন্সর',
        ],
      },
      legal: {
        lastUpdatedLabel: 'সর্বশেষ আপডেট',
        lastUpdatedDate: 'ডিসেম্বর ২০২৬',
        privacyTitle: 'গোপনীয়তা নীতি (Privacy Policy)',
        privacyIntro: 'ClearDoc AI PDF Pro ন্যূনতম ডেটা ব্যবহারের নীতিতে তৈরি। এই অ্যাপ ব্যবহার করতে কোনো অ্যাকাউন্ট বা লগইনের প্রয়োজন নেই।',
        privacyPoints: [
          {
            heading: '১. আপনি যে কনটেন্ট ব্যবহার করেন',
            body: 'কেবল আপনি নিজে যেসব ফাইল বা তথ্য টুলে দেন — যেমন ডকুমেন্ট বা সিগনেচারের ছবি, PDF ফাইল, টাইপ বা পেস্ট করা টেক্সট এবং ভয়েস-টু-টেক্সট চালু থাকা অবস্থার কথা — সেগুলোই প্রক্রিয়াজাত হয়। আপনার ডিভাইস থেকে কোনো কিছু স্বয়ংক্রিয়ভাবে সংগ্রহ করা হয় না।',
          },
          {
            heading: '২. ডিভাইসে প্রসেসিং বনাম AI প্রসেসিং',
            body: 'ফিল্টার, ব্রাইটনেস/কন্ট্রাস্ট, ম্যানুয়াল ক্রপ ও টিল্ট, প্রাইভেসি রিড্যাকশন, PDF তৈরি, মার্জ, স্প্লিট, কম্প্রেস, PDF থেকে JPG, এক্সাম ফটো রিসাইজ এবং সিগনেচার আঁকা/পরিষ্কার করার কাজ আপনার ব্রাউজারেই (লোকালি) সম্পন্ন হয়। কেবল আপনি যখন কোনো AI ফিচার ব্যবহার করেন (অটো ক্রপ, OCR / স্ক্যান PDF থেকে টেক্সট, অনুবাদ, বিল/ট্যাক্স CSV, এক্সপ্লেইনার, অটো-নাম বা সিগনেচার এরিয়া সাহায্য), তখন ফলাফল তৈরির জন্য সেই ছবি বা টেক্সটের কমপ্রেসড কপি নিরাপদ HTTPS পথে AI সার্ভিসে পাঠানো হয়।',
          },
          {
            heading: '৩. ভয়েস ইনপুট',
            body: 'ভয়েস-টু-টেক্সট আপনার ব্রাউজারের নিজস্ব স্পিচ রেকগনিশন সুবিধা ব্যবহার করে এবং কেবল রেকর্ডিং চালু থাকলেই কাজ করে। Stop চাপলে বা ট্যাব ছাড়লে সাথে সাথেই বন্ধ হয়ে যায়।',
          },
          {
            heading: '৪. ব্যক্তিগত ডেটা বিক্রি করা হয় না',
            body: 'আমরা আপনার ব্যক্তিগত তথ্য বা ডকুমেন্ট কখনোই কোনো তৃতীয় পক্ষের কাছে বিক্রি, ভাড়া বা বিনিময় করি না এবং কোনো অ্যাড ট্র্যাকার ব্যবহার করি না।',
          },
          {
            heading: '৫. লোকাল স্টোরেজ ও ডেটা মোছার উপায়',
            body: 'কেবল ভাষা ও থিম পছন্দ, সাম্প্রতিক এক্সপোর্টের হালকা তালিকা (ফাইলের নাম, সাইজ ও পেজ সংখ্যা — মূল PDF ফাইল নয়) এবং অসংরক্ষিত OCR, অনুবাদ ও ভয়েস ড্রাফট আপনার ব্রাউজারে জমা থাকে। আপনি যেকোনো সময় নিচের বাটন বা “পছন্দ ও ডেটা” অংশ থেকে এসব ডেটা মুছে রিসেট করতে পারবেন।',
          },
        ],
        clearDataInlineBtn: 'লোকাল ডেটা দেখুন বা মুছুন',
        termsTitle: 'ব্যবহারের শর্তাবলী ও AI সতর্কবার্তা',
        termsIntro: 'ClearDoc AI PDF Pro ব্যবহার করে আপনি দায়িত্বশীল ও আইনসম্মত ব্যবহারে সম্মত হচ্ছেন।',
        termsPoints: [
          {
            heading: '১. আইনসম্মত ডকুমেন্ট ব্যবহার',
            body: 'আপনি যেসব ডকুমেন্ট, ছবি, সিগনেচার বা লেখা প্রক্রিয়াজাত করেন তার সম্পূর্ণ দায়ভার আপনার। কেবল নিজের মালিকানাধীন বা অনুমতিপ্রাপ্ত কাগজপত্রই স্ক্যান, এডিট, অনুবাদ, রিড্যাক্ট বা স্বাক্ষর করুন। জালিয়াতি, প্রতারণা বা অন্যের গোপনীয়তা লঙ্ঘনের কাজে অ্যাপটি ব্যবহার করবেন না।',
          },
          {
            heading: '২. ভিজ্যুয়াল হাতের লেখা সিগনেচার',
            body: 'সিগনেচার টুল আপনার হাতের লেখা স্বাক্ষর পরিষ্কার করে ছবি আকারে চিঠি বা PDF-এ বসাতে সাহায্য করে। এটি কোনো ক্রিপ্টোগ্রাফিক বা সরকারি ডিজিটাল সার্টিফিকেট (যেমন DSC বা Aadhaar eSign) নয়। যেখানে আইনগত ডিজিটাল সার্টিফিকেট বাধ্যতামূলক সেখানে এটি বিকল্প হিসেবে ব্যবহার করা উচিত নয়।',
          },
          {
            heading: '৩. সংরক্ষণ ও ব্যাকআপ',
            body: 'বর্তমান স্ক্যান সেশনের পেজগুলো অস্থায়ীভাবে ব্রাউজার মেমোরিতে থাকে। তাই ব্রাউজার বন্ধ বা রিসেট করার আগে গুরুত্বপূর্ণ PDF, CSV, ছবি বা টেক্সট ফাইল ডাউনলোড করে রাখুন। অফলাইন টুলগুলো লোড হলে ইন্টারনেট ছাড়াই চলে, তবে AI ফিচারের জন্য ইন্টারনেট প্রয়োজন।',
          },
        ],
        aiNoticeTitle: 'গুরুত্বপূর্ণ AI নির্ভুলতা সতর্কবার্তা',
        aiNoticeBody: 'AI দ্বারা তৈরি টেক্সট (OCR), অনুবাদ, বিল/ট্যাক্স CSV টেবিল, অটো-ক্রপ, ফাইলের নামের সাজেশন ও ব্যাখ্যায় কখনো কখনো ভুল থাকতে পারে — বিশেষ করে ঝাপসা ছবি, হালকা কালি, সিল বা হাতের লেখার ক্ষেত্রে। আইনি, চিকিৎসা, ব্যাংকিং, কর (Tax), একাডেমিক বা সরকারি গুরুত্বপূর্ণ কাজে ব্যবহারের আগে অবশ্যই নিজে যাচাই করে নিন।',
      },
    },
    pdfEditor: {
      buttonLabel: 'পিডিএফ এডিট',
      quickSub: 'টেক্সট, সই, পেজ সাজানো ও মার্জ (অফলাইন)',
      pickerTitle: 'পিডিএফ এডিট করুন',
      pickerSubtitle: 'আপনার ডিভাইস থেকে একটি PDF বেছে নিন অথবা ডকুমেন্ট লাইব্রেরি থেকে সেভ করা PDF খুলুন।',
      chooseDeviceTitle: 'ডিভাইস থেকে PDF বেছে নিন',
      chooseDeviceDesc: 'যেকোনো .pdf ফাইল খুলুন — সম্পূর্ণ অফলাইনে আপনার ডিভাইসে এডিট হবে।',
      chooseDeviceBtn: 'PDF ফাইল বাছুন',
      librarySectionTitle: 'ডকুমেন্ট লাইব্রেরি থেকে বাছুন',
      libraryEmpty: 'ডকুমেন্ট লাইব্রেরিতে এখনো কোনো সেভ করা PDF নেই। এখানে তৈরি বা এডিট করা PDF স্বয়ংক্রিয়ভাবে দেখা যাবে।',
      openInEditor: 'এডিট',
      loadingDoc: 'PDF পেজ লোড হচ্ছে…',
      saveButton: 'এডিট PDF সেভ',
      savingButton: 'সেভ হচ্ছে…',
      savedToast: 'এডিট করা PDF ডাউনলোড এবং ডকুমেন্ট লাইব্রেরিতে সেভ হয়েছে।',
      saveError: 'এডিট করা PDF সেভ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      loadError: 'এই PDF খোলা যায়নি। ফাইলটি ক্ষতিগ্রস্ত বা পাসওয়ার্ড লক করা নয় তা নিশ্চিত করুন।',
      invalidPdfError: 'অনুগ্রহ করে একটি সঠিক .pdf ফাইল বেছে নিন।',
      fileUnavailable: 'এই পুরোনো PDF লোকালি সংরক্ষিত নেই। অনুগ্রহ করে ডিভাইস থেকে ফাইলটি বাছুন।',
      mergedToast: 'নতুন PDF পেজগুলো যুক্ত হয়েছে।',
      undo: 'আনডু',
      redo: 'রিডু',
      tools: {
        editText: 'টেক্সট এডিট',
        text: 'টেক্সট যোগ',
        draw: 'সই / আঁকা',
        pages: 'পেজ',
        merge: 'মার্জ PDF',
      },
      editTextPanel: {
        selectMode: 'টেক্সট বাছুন',
        whiteoutBox: 'হোয়াইটআউট বক্স',
        whiteoutBrush: 'ইরেজার ব্রাশ',
        selectHint: 'যেকোনো শব্দে ট্যাপ বা টেনে সিলেক্ট করে মুছুন বা বদলান।',
        selectEmptyHint: 'স্ক্যান করা পেজ — মুছতে হোয়াইটআউট বক্স বা ইরেজার ব্রাশ ব্যবহার করুন।',
        whiteoutBoxHint: 'যেকোনো শব্দের ওপর বক্স টেনে পরিষ্কারভাবে মুছে দিন।',
        whiteoutBrushHint: 'যেকোনো অংশের ওপর ব্রাশ টেনে পেজের রঙের সাথে মিশিয়ে মুছুন।',
        cutEraseBtn: 'কাট / মুছুন',
        editReplaceBtn: 'এডিট / বদলান',
        brushSize: 'সাইজ',
      },
      textPanel: {
        hint: 'পেজের যেকোনো জায়গায় ট্যাপ করে টেক্সট বসান বা টেক্সট বক্স যোগ চাপুন।',
        addBtn: 'টেক্সট বক্স যোগ',
        placeholder: 'PDF-এ বসানোর লেখা লিখুন…',
        fontSize: 'সাইজ',
        color: 'রঙ',
        deleteSelected: 'বক্স মুছুন',
        dragHint: 'সরাতে টেনে নিন · সাইজ বদলাতে কোণা টানুন',
        weight: 'ওজন',
        normal: 'স্বাভাবিক',
        bold: 'বোল্ড',
        fontStyle: 'ফন্ট',
        sans: 'Sans',
        serif: 'Serif',
        mono: 'Mono',
        bgFill: 'ব্যাকগ্রাউন্ড',
        bgNone: 'নেই',
      },
      drawPanel: {
        hint: 'নিচের পেজের ওপর আঙুল বা মাউস দিয়ে সই বা দাগ আঁকুন।',
        color: 'কালি',
        strokeSize: 'পুরুত্ব',
        thin: 'চিকন',
        medium: 'মাঝারি',
        bold: 'মোটা',
        undo: 'আনডু',
        clearPage: 'পেজ মুছুন',
      },
      pagesPanel: {
        title: 'পেজ ম্যানেজ করুন',
        hint: 'সেভ করার আগে পেজ ঘোরান, ক্রম বদলান বা মুছে ফেলুন।',
        rotate: '৯০° ঘোরান',
        moveEarlier: 'বামে সরান',
        moveLater: 'ডানে সরান',
        deletePage: 'মুছুন',
        cannotDeleteLast: 'কমপক্ষে একটি পেজ থাকতে হবে।',
        doneViewing: 'পেজে ফিরুন',
      },
      mergePanel: {
        title: 'আরেকটি PDF যুক্ত করুন',
        desc: 'এই ডকুমেন্টের শেষে অন্য একটি PDF ফাইলের পেজগুলো যোগ করুন।',
        appendDeviceBtn: 'ডিভাইস থেকে PDF যুক্ত করুন',
        appendLibraryTitle: 'অথবা ডকুমেন্ট লাইব্রেরি থেকে যুক্ত করুন',
        noLibraryPdfs: 'ডকুমেন্ট লাইব্রেরিতে আর কোনো সেভ করা PDF নেই।',
        appending: 'PDF যুক্ত হচ্ছে…',
        appendBtn: 'যুক্ত করুন',
      },
    },
  },

  hi: {
    appName: 'ClearDoc AI PDF Pro',
    appShort: 'ClearDoc',
    tabs: {
      scan: 'फ़ोटो ऑटो क्रॉप',
      scanShort: 'क्रॉप',
      pdf2text: 'पीडीएफ से टेक्स्ट',
      pdf2textShort: 'टेक्स्ट',
      signature: 'हस्ताक्षर',
      signatureShort: 'साइन',
      pdf: 'पीडीएफ स्टूडियो',
      pdfShort: 'पीडीएफ',
      ai: 'एआई स्टूडियो',
      aiShort: 'एआई',
      voice: 'वॉइस',
      voiceShort: 'वॉइस',
    },
    theme: {
      light: 'लाइट मोड',
      dark: 'डार्क मोड',
      toggleTooltip: 'लाइट या डार्क थीम बदलें',
    },
    viewMode: {
      desktopLabel: 'डेस्कटॉप मोड',
      desktopShort: 'डेस्कटॉप',
      mobileLabel: 'मोबाइल व्यू',
      switchToDesktop: 'डेस्कटॉप मोड चालू करें (चौड़ा लेआउट)',
      switchToMobile: 'डेस्कटॉप मोड चालू — मोबाइल व्यू के लिए टैप करें',
      desktopEnabledToast: 'डेस्कटॉप मोड चालू हो गया — चौड़ा वर्कस्पेस सक्रिय है।',
      mobileEnabledToast: 'मोबाइल व्यू पर स्विच किया गया।',
    },
    shareApk: {
      label: 'APK शेयर करें',
      tooltip: 'ClearDoc AI PDF APK शेयर करें',
      copiedToast: 'APK लिंक कॉपी हो गया!',
      sharedToast: 'APK लिंक शेयर हो गया!',
      copyFailedToast: 'APK लिंक अपने आप कॉपी नहीं हो सका।',
    },
    shareModal: {
      title: 'पीडीएफ शेयर करें',
      subtitle: 'इस ब्राउज़र में सीधी फ़ाइल शेयरिंग समर्थित नहीं है। पीडीएफ डाउनलोड करें या WhatsApp / ईमेल पर भेजने के लिए शेयर लिंक कॉपी करें।',
      downloadPdf: 'पीडीएफ डाउनलोड',
      copyLink: 'शेयर लिंक कॉपी करें',
      creatingLink: 'लिंक बन रहा है…',
      linkCopied: 'शेयर करने योग्य पीडीएफ लिंक कॉपी हो गया!',
      linkCopiedShort: 'लिंक कॉपी हुआ!',
      linkCopyFailed: 'लिंक अपने आप कॉपी नहीं हुआ। नीचे से चुनकर कॉपी करें।',
      linkReadyLabel: 'शेयर करने योग्य लिंक',
      localLinkNote: 'ऑफ़लाइन मोड — यह लिंक केवल इसी ब्राउज़र में काम करेगा। दूसरे डिवाइस पर भेजने के लिए पीडीएफ डाउनलोड करें।',
      fileUnavailable: 'यह पुरानी फ़ाइल कैश होने से पहले सेव हुई थी। शेयर करने के लिए कृपया पीडीएफ दोबारा एक्सपोर्ट करें।',
    },
    pwa: {
      install: 'ऐप इंस्टॉल',
      installIOS: 'इंस्टॉल',
      iosTitle: 'iPhone / iPad पर इंस्टॉल करें',
      iosStep1: 'Safari टूलबार में Share बटन पर टैप करें।',
      iosStep2: 'नीचे स्क्रॉल करके Add to Home Screen चुनें।',
      close: 'बंद करें',
      offline: 'ऑफ़लाइन मोड — ऑटो क्रॉप, फ़िल्टर, हस्ताक्षर और PDF टूल डिवाइस पर चल रहे हैं।',
      localOcrFallback: 'डिवाइस पर फ़्री लोकल OCR का उपयोग हो रहा है।',
      localOcrRunning: 'आपके डिवाइस पर फ़्री लोकल OCR चल रहा है…',
      localOcrUnavailable: 'ऑफ़लाइन OCR के लिए इस भाषा पैक का एक बार ऑनलाइन कैश होना ज़रूरी है। थोड़ी देर इंटरनेट जोड़कर फिर प्रयास करें।',
    },
    common: {
      pages: 'पृष्ठ',
      page: 'पृष्ठ',
      cancel: 'रद्द करें',
      apply: 'लागू करें',
      reset: 'रीसेट',
      done: 'पूर्ण',
      clear: 'साफ़ करें',
      delete: 'हटाएँ',
      download: 'डाउनलोड',
      share: 'शेयर',
      preview: 'प्रीव्यू',
      upload: 'अपलोड',
      processing: 'प्रोसेस हो रहा है…',
      copy: 'कॉपी',
      copied: 'कॉपी हुआ',
      close: 'बंद करें',
      addRow: 'पंक्ति जोड़ें',
      addColumn: 'कॉलम जोड़ें',
      save: 'सेव करें',
      optional: 'वैकल्पिक',
      of: 'में से',
      back: 'वापस',
      noPagesYet: 'अभी कोई स्कैन किया हुआ पृष्ठ नहीं है',
      goToScan: 'स्मार्ट स्कैन खोलें',
      privacyNote: 'डिवाइस पर PDF टूल · केवल उपयोग करने पर AI चलता है',
    },
    unsavedWarning: 'आपके पास बिना सेव किए स्कैन पृष्ठ हैं। पेज छोड़ने पर वे हट जाएँगे।',
    pdfToText: {
      title: 'पीडीएफ से टेक्स्ट',
      subtitle: 'कोई भी डिजिटल या स्कैन की गई पीडीएफ अपलोड करें और हिन्दी, अंग्रेजी या বাংলা में साफ़ टेक्स्ट निकालें।',
      uploadPdf: 'पीडीएफ अपलोड',
      changePdf: 'दूसरी पीडीएफ',
      langHint: 'टेक्स्ट की भाषा',
      modeAuto: 'फ़ास्ट ऑटो',
      modeAiOcr: 'एआई OCR (स्कैन)',
      dropTitle: 'टेक्स्ट निकालने के लिए पीडीएफ चुनें',
      dropHint: 'डिजिटल पेज का टेक्स्ट तुरंत निकलता है; स्कैन पेज एआई OCR से लाइव स्ट्रीम होंगे।',
      readingPageStatus: 'पेज पढ़ा जा रहा है',
      ocrPageStatus: 'एआई OCR स्कैन जारी',
      stop: 'रोकें',
      reExtract: 'फिर से निकालें',
      outputLabel: 'निकाला गया टेक्स्ट',
      copyText: 'टेक्स्ट कॉपी',
      downloadTxt: '.txt डाउनलोड',
      downloadPdf: 'टाइप्ड PDF',
      pdfDownloadedToast: 'साफ़ टाइप्ड PDF डाउनलोड हो गई।',
      localOcrBadge: 'लोकल OCR',
      freeLocalMode: 'लोकल OCR (फ़्री)',
      streamingPlaceholder: 'टेक्स्ट निकाला जा रहा है…',
      emptyPlaceholder: 'निकाला गया टेक्स्ट यहाँ दिखाई देगा।',
      emptyPage: 'खाली या अस्पष्ट पृष्ठ',
      noTextFound: 'कोई पठनीय टेक्स्ट नहीं मिला। एआई OCR मोड आज़माएँ।',
      doneToast: 'पीडीएफ से टेक्स्ट निकल गया।',
      stoppedToast: 'रोका गया। अब तक निकला टेक्स्ट नीचे सुरक्षित है।',
      copyFailed: 'अपने आप कॉपी नहीं हुआ। कृपया टेक्स्ट चुनकर कॉपी करें।',
      downloadedTxt: 'टेक्स्ट फ़ाइल डाउनलोड हो गई।',
    },
    signatureHub: {
      title: 'हस्ताक्षर',
      subtitle: 'फ़ोटो से केवल पारदर्शी स्याही निकालें या ड्रॉ करें — PNG कॉपी करें, पीडीएफ बनाएँ या पत्र पर रखें।',
      scanPhotoBtn: 'फ़ोटो स्कैन (एआई)',
      stepOneTitle: '1. आपका पारदर्शी हस्ताक्षर',
      stepTwoTitle: '2. पत्र / पीडीएफ पर रखें',
      emptySigTitle: 'अभी कोई हस्ताक्षर सेव नहीं है',
      emptySigHint: 'कागज़ पर हस्ताक्षर की फ़ोटो लें या अपलोड करें, ड्रॉ करें, या कॉपी किया PNG पेस्ट करें।',
      downloadSoloPdf: 'हस्ताक्षर पीडीएफ डाउनलोड',
      soloPdfDownloaded: 'हस्ताक्षर पीडीएफ डाउनलोड हो गई।',
      adjustPosition: 'रखें व आकार बदलें',
      useScannedTitle: 'स्कैन किए गए पेज पर साइन करें',
      useScannedHint: 'अपने मौजूदा स्कैन दस्तावेज़ पर यह पारदर्शी हस्ताक्षर लगाकर एक्सपोर्ट करें।',
      openHubBtn: 'हस्ताक्षर खोलें',
    },
    scan: {
      heroTitle: 'स्कैन करें, साफ़ करें और प्रिंट-रेडी पीडीएफ बनाएँ',
      heroSubtitle: 'धुंधली फ़ोटो साफ़ करें, निजी जानकारी छिपाएँ और कुछ ही सेकंड में डिवाइस पर पीडीएफ तैयार करें।',
      captureCamera: 'कैमरा स्कैन',
      uploadGallery: 'फ़ोटो अपलोड',
      coreToolsTitle: 'मुख्य टूल',
      coreAutoCropSub: '1 या ज़्यादा फ़ोटो चुनें — किनारे तुरंत ऑटो क्रॉप होंगे',
      corePdfToTextSub: 'पीडीएफ से टेक्स्ट निकालें और 1 टैप में कॉपी करें',
      coreSignatureSub: 'केवल स्याही निकालें, कॉपी, पीडीएफ या पत्र पर रखें',
      autoCropping: 'एआई ऑटो क्रॉप हो रहा है…',
      autoCroppedToast: 'दस्तावेज़ के किनारे ऑटो क्रॉप हो गए।',
      autoCroppedLocalToast: 'डिवाइस के लोकल इंजन से ऑटो क्रॉप हुआ।',
      autoCropToggleLabel: 'ऑटो क्रॉप',
      autoCropOn: 'चालू',
      autoCropOff: 'बंद',
      autoCropAlreadyClean: 'फ़ोटो पहले से साफ़ फ़्रेम में है। ज़रूरत हो तो मैन्युअल क्रॉप करें।',
      autoCropError: 'ऑटो क्रॉप उपलब्ध नहीं — पूरी फ़ोटो रखी गई है। मैन्युअल क्रॉप उपयोग करें।',
      rerunAutoCrop: 'फिर ऑटो क्रॉप',
      cropResetToast: 'क्रॉप रीसेट हो गया।',
      autoTextStreaming: 'टेक्स्ट लाइव निकल रहा है…',
      extractAgain: 'फिर निकालें',
      quickActionsTitle: 'त्वरित विकल्प',
      shortcuts: {
        deblur: 'धुंधली फ़ोटो ठीक करें',
        deblurSub: 'डीब्लर मोड में खुलेगा',
        idCard: 'आईडी कार्ड (आगे + पीछे)',
        idCardSub: '1 A4 पेज पर व्यवस्थित',
        under200: '200KB से कम पीडीएफ',
        under200Sub: 'सरकारी व नौकरी पोर्टल',
        handwriting: 'लिखावट से पीडीएफ',
        handwritingSub: 'हिन्दी / अंग्रेजी / বাংলা OCR',
        mergeSplit: 'पीडीएफ मर्ज / स्प्लिट',
        mergeSplitSub: 'पीडीएफ टूलकिट खोलें',
        voicePdf: 'वॉइस से पीडीएफ',
        voicePdfSub: '3 भाषाओं में बोलकर लिखें',
      },
      stepCapture: '1. फ़ोटो लें',
      stepEnhance: '2. साफ़ करें',
      stepExport: '3. पीडीएफ बनाएँ',
      pageManager: 'स्कैन किए गए पृष्ठ',
      addMore: 'और जोड़ें',
      moveUp: 'ऊपर करें',
      moveDown: 'नीचे करें',
      rotate90: '90° घुमाएँ',
      deletePage: 'पृष्ठ हटाएँ',
      goExportPdf: 'पीडीएफ तैयार करें',
      openInAi: 'एआई स्टूडियो में खोलें',
      studioModes: {
        enhance: 'फ़िल्टर व स्पष्टता',
        crop: 'मैन्युअल क्रॉप',
        autoText: 'ऑटो टेक्स्ट',
        redact: 'निजी जानकारी छिपाएँ',
      },
      filters: {
        original: 'ओरिजिनल',
        magic: 'ऑटो मैजिक स्कैन',
        bw: 'प्रो ब्लैक-व्हाइट',
        crisp: 'क्रिस्प टेक्स्ट',
        grayscale: 'ग्रेस्केल',
        vivid: 'फ़ोटो विविड',
      },
      bwSensitivity: 'टेक्स्ट गहराई / संवेदनशीलता',
      bwLighter: 'साफ़ कागज़',
      bwBolder: 'गहरा / हल्का टेक्स्ट',
      brightness: 'ब्राइटनेस',
      contrast: 'कंट्रास्ट',
      sharpness: 'शार्पनेस',
      holdCompare: 'असली देखने के लिए दबाए रखें',
      showingOriginal: 'असली फ़ोटो',
      applyCurrent: 'वर्तमान पृष्ठ पर लागू',
      applyAll: 'सभी पृष्ठों पर लागू करें',
      resetEdits: 'रीसेट',
      tiltLabel: 'तिरछापन सीधा करें',
      cropLeft: 'बाएँ',
      cropRight: 'दाएँ',
      cropTop: 'ऊपर',
      cropBottom: 'नीचे',
      cropHint: 'कोनों के हैंडल खींचें या स्लाइडर से कागज़ को सही तरह फ़्रेम करें।',
      resetCrop: 'फ़्रेम रीसेट',
      redactHint: 'फ़ोन नंबर, आईडी नंबर या पता स्थायी रूप से छिपाने के लिए उस पर खींचें।',
      redactBlack: 'काला बॉक्स',
      redactBlur: 'पिक्सल ब्लर',
      undoRedact: 'पिछला हटाएँ',
      clearRedacts: 'सभी हटाएँ',
      cameraModalTitle: 'कैमरे से स्कैन करें',
      takePhoto: 'फ़ोटो खींचें',
      switchCamera: 'कैमरा बदलें',
      cameraDenied: 'कैमरा अनुमति नहीं मिली। कृपया "फ़ोटो अपलोड" विकल्प का उपयोग करें।',
      idModal: {
        title: 'आईडी कार्ड (आगे + पीछे) → A4 पीडीएफ',
        subtitle: 'दोनों तरफ़ की फ़ोटो अपलोड करें; वे एक प्रिंट-रेडी A4 पेज के बीच में सेट हो जाएँगी।',
        frontLabel: 'आगे का हिस्सा',
        backLabel: 'पीछे का हिस्सा',
        uploadFront: 'आगे की फ़ोटो चुनें',
        uploadBack: 'पीछे की फ़ोटो चुनें',
        addToPages: 'स्कैनर में जोड़ें',
        downloadA4: 'A4 पीडीएफ डाउनलोड',
        needBoth: 'कृपया आगे और पीछे दोनों फ़ोटो अपलोड करें।',
        cutGuide: 'काटने के लिए हल्की रेखा दिखाएँ',
      },
      deblurModeActive: 'डीब्लर मोड चालू — धुंधली फ़ोटो खींचें या चुनें।',
      emptyTitle: 'पहला पृष्ठ स्कैन करने के लिए तैयार',
      emptyBody: 'कैमरे से फ़ोटो लें या गैलरी से एक या अधिक चित्र चुनें।',
    },
    pdf: {
      subCreate: 'पीडीएफ बनाएँ',
      subToolkit: 'मौजूदा पीडीएफ संपादित करें',
      subResizer: 'फ़ोटो व हस्ताक्षर रीसाइज़र',
      fileName: 'फ़ाइल का नाम',
      fileNamePlaceholder: 'ClearDoc_Document',
      aiAutoName: 'एआई ऑटो-नाम',
      autoNaming: 'नाम बन रहा है…',
      layoutTitle: 'पेज लेआउट',
      pageSize: 'पेज साइज़',
      sizeA4: 'A4',
      sizeLetter: 'Letter',
      sizeFit: 'फ़ोटो के अनुसार',
      orientation: 'दिशा',
      portrait: 'खड़ा (Portrait)',
      landscape: 'आड़ा (Landscape)',
      margins: 'मार्जिन',
      marginNone: 'कोई नहीं',
      marginSmall: 'कम',
      marginNormal: 'सामान्य',
      pageNumbers: 'पेज नंबर (Page 1 of N)',
      compressTitle: 'सटीक KB कंप्रेसर',
      originalSize: 'असली साइज़',
      under500: '500 KB से कम',
      under200: '200 KB से कम',
      under100: '100 KB से कम',
      estimatedSize: 'अनुमानित साइज़',
      calculating: 'गणना हो रही है…',
      securityTitle: 'पासवर्ड, स्टाम्प व हस्ताक्षर',
      passwordLabel: 'पीडीएफ पासवर्ड लॉक',
      passwordPlaceholder: 'पासवर्ड न चाहिए तो खाली छोड़ें',
      stampLabel: 'क्विक स्टाम्प (आज की तारीख सहित)',
      stampNone: 'कोई नहीं',
      watermarkLabel: 'तिरछा वॉटरमार्क टेक्स्ट',
      watermarkPlaceholder: 'जैसे: DRAFT या केवल कार्यालय उपयोग हेतु',
      signatureLabel: 'डिजिटल हस्ताक्षर (किसी भी पृष्ठ पर रखें)',
      drawSignature: 'हस्ताक्षर बनाएँ / स्कैन',
      changeSignature: 'हस्ताक्षर बदलें',
      removeSignature: 'हटाएँ',
      signatureModalTitle: 'अपने हस्ताक्षर जोड़ें',
      signatureHint: 'नीचे उँगली या माउस से साफ़ हस्ताक्षर करें।',
      signatureDrawTab: 'ड्रॉ करें',
      signatureUploadTab: 'फ़ोटो / कागज़ से स्कैन',
      signatureUploadHint: 'कागज़ पर किए हस्ताक्षर की फ़ोटो लें या अपलोड करें। हल्की या ज़ूम की गई फ़ोटो भी साफ़, गहरी और पारदर्शी बनेगी।',
      signatureTakePhoto: 'कैमरा',
      signatureChoosePhoto: 'फ़ोटो अपलोड करें',
      signatureChangePhoto: 'बदलें',
      signatureInkThreshold: 'स्याही गहराई / क्लीनअप',
      signatureCleanerBg: 'साफ़ कागज़',
      signatureDarkerInk: 'गहरी / हल्की स्याही',
      signatureInkColor: 'स्याही का रंग',
      signatureToneOriginal: 'असली',
      signatureToneBlack: 'काला',
      signatureToneBlue: 'नीला',
      signatureCropArea: 'क्रॉप करें',
      sigAiDetecting: 'एआई हस्ताक्षर की स्याही पहचान रहा है…',
      sigAiApplied: 'एआई ने केवल हस्ताक्षर की स्याही निकाली — बैकग्राउंड पारदर्शी और सेटिंग्स तैयार हैं।',
      sigAiNotFound: 'अपने आप साफ़ हस्ताक्षर नहीं मिला। क्रॉप टूल से मैन्युअल चुनें।',
      sigAiError: 'अभी एआई पहचान उपलब्ध नहीं है। क्रॉप या गहराई स्लाइडर का उपयोग करें।',
      sigAiAutoExtract: 'एआई पहचान',
      sigRemoveLines: 'कॉपी की लाइन / बॉर्डर हटाएँ',
      sigCopyPng: 'हस्ताक्षर कॉपी करें (पारदर्शी PNG)',
      sigCopyShort: 'कॉपी PNG',
      sigCopiedPng: 'पारदर्शी PNG के रूप में कॉपी हुआ!',
      sigCopiedFallback: 'क्लिपबोर्ड ब्लॉक था — पारदर्शी PNG डाउनलोड हुआ।',
      sigPasteButton: 'पेस्ट PNG',
      sigPastedOk: 'क्लिपबोर्ड से हस्ताक्षर पेस्ट हुआ।',
      sigPasteEmpty: 'क्लिपबोर्ड में कोई छवि नहीं मिली (या ब्राउज़र ने अनुमति नहीं दी)।',
      sigSaveAndPlace: 'सेव और रखें',
      saveSignature: 'हस्ताक्षर सेव करें',
      sigPlaceButton: 'पत्र / पीडीएफ पर रखें',
      sigPlaceTitle: 'हस्ताक्षर रखें व आकार बदलें',
      sigPlaceHint: 'हस्ताक्षर को खींचें या पत्र की सिग्नेचर लाइन पर सीधे टैप करें।',
      sigPositionLabel: 'त्वरित स्थान',
      sigPosBottomLeft: 'नीचे बाएँ',
      sigPosBottomCenter: 'नीचे बीच में',
      sigPosBottomRight: 'नीचे दाएँ',
      sigPosCustom: 'कस्टम स्थान',
      sigSizeLabel: 'हस्ताक्षर आकार',
      sigTargetPageLabel: 'किस पृष्ठ पर लगाएँ',
      sigPageLast: 'अंतिम पृष्ठ',
      sigPageFirst: 'पहला पृष्ठ',
      sigPageAll: 'सभी पृष्ठ',
      sigPageSpecific: 'पृष्ठ संख्या',
      qrLabel: 'QR कोड जोड़ें (अंतिम पृष्ठ के नीचे बाईं ओर)',
      qrPlaceholder: 'UPI आईडी (जैसे name@upi) या वेबसाइट URL पेस्ट करें',
      qrRemove: 'हटाएँ',
      qrHintUpi: 'UPI आईडी पहचानी गई — स्कैन-टू-पे QR तैयार है।',
      qrHintUrl: 'स्कैन करने योग्य लिंक QR कोड तैयार है।',
      qrCaptionUpi: 'SCAN TO PAY',
      qrCaptionLink: 'SCAN QR',
      previewPdf: 'पीडीएफ प्रीव्यू',
      downloadPdf: 'पीडीएफ डाउनलोड',
      sharePdf: 'पीडीएफ शेयर करें',
      exportPdf: 'PDF एक्सपोर्ट',
      exportSharePdf: 'एक्सपोर्ट व शेयर PDF',
      exportMenu: {
        title: 'एक्सपोर्ट विकल्प',
        download: 'डाउनलोड PDF',
        saving: 'सेव हो रहा है...',
        whatsapp: 'WhatsApp',
        opening: 'खुल रहा है...',
        moreShare: 'अन्य शेयर',
        sharing: 'शेयर हो रहा है...',
        print: 'प्रिंट PDF',
        preparing: 'तैयार हो रहा है...',
        whatsappFallbackHint: 'पीडीएफ आपके डिवाइस में सेव हो गई है। भेजने के लिए WhatsApp खोलें:',
        openWhatsapp: 'WhatsApp खोलें',
      },
      previewTitle: 'पीडीएफ प्रीव्यू',
      buildingPdf: 'पीडीएफ बन रहा है…',
      emptyCreateTitle: 'पीडीएफ बनाने के लिए पृष्ठ जोड़ें',
      emptyCreateBody: 'स्मार्ट स्कैन में फ़ोटो अपलोड करें, या "मौजूदा पीडीएफ संपादित करें" पर जाएँ।',
      toolkit: {
        mergeTitle: 'पीडीएफ मर्ज करें',
        mergeDesc: '2 या अधिक पीडीएफ चुनें, क्रम बदलें और एक फ़ाइल में जोड़ें।',
        selectPdfs: 'पीडीएफ फ़ाइलें जोड़ें',
        mergeNow: 'मर्ज व डाउनलोड',
        needTwoPdfs: 'मर्ज करने के लिए कम से कम 2 पीडीएफ चुनें।',
        splitTitle: 'पीडीएफ स्प्लिट / पृष्ठ निकालें',
        splitDesc: 'चयनित पृष्ठों की सीमा लिखें (जैसे: 1-3, 5) और नया पीडीएफ पाएँ।',
        selectOnePdf: 'पीडीएफ फ़ाइल चुनें',
        totalPages: 'कुल पृष्ठ',
        pageRangeLabel: 'पृष्ठ सीमा',
        pageRangePlaceholder: 'जैसे: 1-3, 5',
        invalidRange: 'कृपया कुल पृष्ठों के भीतर सही नंबर लिखें।',
        extractNow: 'निकालें व डाउनलोड',
        toJpgTitle: 'पीडीएफ से JPG चित्र',
        toJpgDesc: 'अपलोड किए गए पीडीएफ के हर पृष्ठ को साफ़ JPG फ़ोटो में बदलें।',
        convertToJpg: 'JPG में बदलें',
        downloadJpg: 'JPG सेव',
        downloadAllJpgs: 'सभी JPG डाउनलोड',
        compressTitle: 'मौजूदा पीडीएफ कंप्रेस करें',
        compressDesc: 'किसी भी पीडीएफ का आकार अपनी चुनी हुई KB सीमा से नीचे लाएँ।',
        targetSize: 'लक्ष्य आकार सीमा',
        compressNow: 'कंप्रेस व डाउनलोड',
        originalLabel: 'पहले',
        resultLabel: 'बाद में',
        renderingPage: 'पृष्ठ प्रोसेस हो रहा है',
        optimizingPdf: 'पीडीएफ आकार ऑप्टिमाइज़ हो रहा है…',
        signTitle: 'पत्र / पीडीएफ पर हस्ताक्षर रखें',
        signDesc: 'कोई भी पीडीएफ या पत्र की फ़ोटो (JPG/PNG) चुनें, पारदर्शी हस्ताक्षर पेस्ट या स्कैन करके लाइन के ऊपर रखें और एक्सपोर्ट करें।',
        selectPdfOrLetter: 'पीडीएफ या पत्र की फ़ोटो चुनें',
        invalidPdfOrLetter: 'कृपया सही पीडीएफ या छवि (JPG, PNG, WebP) चुनें।',
        signNow: 'हस्ताक्षर सहित डाउनलोड',
        needSignature: 'कृपया पहले अपना हस्ताक्षर बनाएँ या स्कैन करें।',
      },
      resizer: {
        title: 'सरकारी परीक्षा फ़ोटो व हस्ताक्षर रीसाइज़र',
        desc: 'पासपोर्ट फ़ोटो या हस्ताक्षर अपलोड करें — ऑटो-क्रॉप, सटीक आकार और पोर्टल की KB सीमा से नीचे JPG तुरंत तैयार करें।',
        presetLabel: 'आधिकारिक प्रीसेट चुनें',
        passportLabel: 'पासपोर्ट फ़ोटो: 3.5×4.5cm, 50KB से कम',
        signatureLabel: 'हस्ताक्षर: 3.5×1.5cm, 20KB से कम',
        uploadPrompt: 'फ़ोटो या हस्ताक्षर अपलोड करें (JPG / PNG)',
        changePhoto: 'दूसरा चित्र चुनें',
        dimensionsLabel: 'आउटपुट पिक्सल',
        printSizeLabel: 'प्रिंट आकार',
        originalLabel: 'असली साइज़',
        outputLabel: 'तैयार JPG',
        underLimit: 'सीमा के भीतर',
        autoCropNotePassport: 'चेहरे और सिर को सुरक्षित रखते हुए 3.5×4.5 cm में ऑटो-क्रॉप किया गया।',
        autoCropNoteSignature: 'अतिरिक्त सफ़ेद किनारा हटाकर 3.5×1.5 cm फ़्रेम के बीच सेट किया गया।',
        downloadJpg: 'JPG डाउनलोड करें',
        emptyPreview: 'ऑटो-क्रॉप किया गया प्रीव्यू यहाँ दिखेगा।',
      },
    },
    ai: {
      title: 'एआई सुपर स्टूडियो',
      subtitle: 'धुंधला टेक्स्ट सुधारें, हस्तलेखन पढ़ें, हिन्दी/अंग्रेजी/বাংলা अनुवाद करें, बिल से Excel बनाएँ और चैट करें।',
      sourceTitle: 'दस्तावेज़ चित्र',
      fromScanned: 'स्कैन पृष्ठों से',
      uploadFresh: 'नई फ़ोटो अपलोड करें',
      noSourceTitle: 'जाँच के लिए दस्तावेज़ चुनें',
      noSourceBody: 'ऊपर से कोई स्कैन किया पृष्ठ चुनें या नई फ़ोटो अपलोड करें।',
      tools: {
        ocr: 'ब्लर व OCR',
        translate: 'अनुवादक',
        table: 'बिल / टेबल CSV',
        chat: 'व्याख्या व चैट',
      },
      ocrTitle: 'एआई ब्लर रीबिल्ड व हस्तलेखन से पीडीएफ',
      ocrDesc: 'हिन्दी, अंग्रेजी और बांग्ला की धुंधली छपाई या लिखावट सटीक पढ़ता है। अस्पष्ट शब्दों को [अस्पष्ट] लिखता है।',
      runOcr: 'टेक्स्ट निकालें',
      ocrPlaceholder: 'निकाला गया टेक्स्ट यहाँ दिखेगा। पीडीएफ डाउनलोड से पहले इसे संपादित कर सकते हैं…',
      downloadCleanPdf: 'साफ़ टाइप्ड पीडीएफ डाउनलोड',
      translateTitle: 'एआई दस्तावेज़ अनुवादक (EN ↔ BN ↔ HI)',
      translateDesc: 'छपे या हाथ से लिखे दस्तावेज़ का अंग्रेजी, बांग्ला या हिन्दी में सटीक अनुवाद कर पीडीएफ बनाएँ।',
      targetLanguage: '1-क्लिक त्वरित अनुवाद',
      toEnglish: 'अंग्रेज़ी में',
      toBangla: 'बांग्ला में',
      toHindi: 'हिन्दी में',
      draftSaved: 'ड्राफ़्ट ऑटो-सेव्ड',
      resetDraft: 'रीसेट',
      runTranslate: 'अनुवाद करें',
      translatePlaceholder: 'अनुवादित पाठ यहाँ दिखेगा। निर्यात से पहले बदलाव कर सकते हैं…',
      downloadTranslatedPdf: 'अनुवादित पीडीएफ डाउनलोड',
      tableTitle: 'एआई बिल / टेबल से Excel (CSV)',
      tableDesc: 'रसीद, खाता, मार्कशीट या टेबल को संपादन योग्य ग्रिड में बदलें। Excel के लिए UTF-8 BOM सहित निर्यात।',
      runTable: 'टेबल / बिल निकालें',
      uploadBillPhoto: 'बिल / टैक्स फ़ोटो अपलोड करें',
      extractingBill: 'आइटम, टैक्स और कुल राशि तेज़ी से निकाली जा रही है…',
      rowsDetected: 'पंक्तियाँ मिलीं',
      downloadCsv: 'Excel (.csv) डाउनलोड',
      tableTitleInput: 'शीट / फ़ाइल नाम',
      chatTitle: 'एआई व्याख्या व दस्तावेज़ चैट',
      chatDesc: 'त्वरित विकल्प चुनें या कोई भी सवाल पूछें। उत्तर आपकी चुनी गई भाषा में मिलेगा।',
      chipSummary: 'सारांश',
      chipKeyPoints: 'मुख्य बिंदु व तारीखें',
      chipStudy: 'अध्ययन नोट्स व प्रश्नोत्तर',
      chipTranslate: 'अनुवाद',
      chipLegal: 'कानूनी / सरकारी नोटिस समझाएँ',
      attachContextLabel: 'संलग्न संदर्भ',
      attachImage: 'दस्तावेज़ चित्र',
      attachText: 'निकाला / पेस्ट किया टेक्स्ट',
      textContextPlaceholder: 'यहाँ दस्तावेज़ का टेक्स्ट पेस्ट करें या पहले OCR टैब से लोड करें…',
      useOcrText: 'OCR टेक्स्ट लोड करें',
      noContextAttached: 'सटीक उत्तर के लिए ऊपर दस्तावेज़ चित्र या टेक्स्ट संलग्न करें।',
      voiceAskStart: 'बोलकर प्रश्न पूछें',
      voiceAskStop: 'सुनना रोकें',
      chatPlaceholder: 'इस दस्तावेज़ के बारे में कुछ भी पूछें…',
      send: 'भेजें',
      clearChat: 'चैट साफ़ करें',
      chatEmpty: 'ऊपर चित्र या टेक्स्ट जोड़ें, फिर नीचे त्वरित विकल्प चुनें या सवाल पूछें।',
      exportReplyPdf: 'पीडीएफ डाउनलोड',
      sharePdf: 'पीडीएफ शेयर',
      shareReplyPdf: 'शेयर PDF',
    },
    voice: {
      title: 'वॉइस से पीडीएफ',
      subtitle: 'हिन्दी, अंग्रेजी या बांग्ला में बोलें, एक टैप में पेशेवर फ़ॉर्मेट पाएँ और साफ़ पीडीएफ डाउनलोड करें।',
      dictationLang: 'बोलने की भाषा',
      startMic: 'बोलना शुरू करें',
      stopMic: 'सुनना रोकें',
      listening: 'सुन रहा है… साफ़ बोलें',
      tapToSpeak: 'लगातार बोलकर जोड़ने के लिए माइक पर टैप करें',
      micUnsupported: 'इस ब्राउज़र में वॉइस टाइपिंग उपलब्ध नहीं है। Chrome या Edge का उपयोग करें या नीचे टाइप करें।',
      micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग में माइक चालू करें।',
      polishTitle: 'एआई पॉलिश व फ़ॉर्मेट',
      presetLetter: 'औपचारिक आवेदन / पत्र',
      presetNotes: 'साफ़ अध्ययन नोट्स',
      presetInvoice: 'सरल बिल / इनवॉइस',
      polishing: 'फ़ॉर्मेट हो रहा है…',
      docTitleLabel: 'दस्तावेज़ शीर्षक',
      docTitlePlaceholder: 'Voice_Document',
      editorPlaceholder: 'आपके बोले गए शब्द यहाँ दिखेंगे। आप सीधे टाइप या एडिट भी कर सकते हैं…',
      wordCount: 'शब्द',
      downloadPdf: 'पीडीएफ डाउनलोड',
      sharePdf: 'शेयर करें',
      clearText: 'साफ़ करें',
      historyTitle: 'डॉक्यूमेंट लाइब्रेरी',
      clearHistory: 'हिस्ट्री साफ़ करें',
      noHistory: 'आपके द्वारा बनाए गए पीडीएफ तुरंत शेयर करने के लिए यहाँ दिखेंगे।',
      sourceLabels: {
        scan: 'स्मार्ट स्कैन',
        idcard: 'आईडी कार्ड A4',
        merge: 'मर्ज पीडीएफ',
        split: 'स्प्लिट पीडीएफ',
        compress: 'कंप्रेस पीडीएफ',
        ocr: 'एआई OCR पीडीएफ',
        translate: 'अनुवादित पीडीएफ',
        voice: 'वॉइस पीडीएफ',
        edited: 'संपादित पीडीएफ',
      },
    },
    toasts: {
      pagesAdded: 'स्कैन पृष्ठों में जोड़ा गया।',
      appliedToCurrent: 'वर्तमान पृष्ठ पर फ़िल्टर लागू हो गया।',
      appliedToAll: 'सभी पृष्ठों पर फ़िल्टर लागू हो गया।',
      editsReset: 'पृष्ठ के बदलाव रीसेट हुए।',
      filterError: 'यह इमेज प्रोसेस नहीं हो सकी। कृपया दूसरी फ़ोटो आज़माएँ।',
      invalidImageFile: 'यह फ़ाइल फ़ॉर्मेट समर्थित नहीं है। कृपया कोई इमेज फ़ाइल (JPG, PNG या WEBP) चुनें।',
      pdfGenerateError: 'पीडीएफ तैयार नहीं हो सका। कृपया फिर से प्रयास करें।',
      idAdded: 'A4 आईडी कार्ड पृष्ठ स्कैनर में जोड़ा गया।',
      idDownloaded: 'आईडी कार्ड A4 पीडीएफ डाउनलोड हुआ।',
      pdfDownloaded: 'पीडीएफ सफलतापूर्वक डाउनलोड हुआ।',
      pdfShared: 'पीडीएफ शेयर किया गया।',
      shareFallback: 'इस ब्राउज़र में सीधा शेयर उपलब्ध नहीं — पीडीएफ डाउनलोड कर दिया गया।',
      autoNameDone: 'स्मार्ट फ़ाइल नाम सुझाया गया।',
      ocrDone: 'टेक्स्ट सफलतापूर्वक निकाला गया।',
      translateDone: 'अनुवाद पूरा हुआ।',
      tableDone: 'टेबल बन गई। किसी भी सेल पर क्लिक करके एडिट करें।',
      csvDownloaded: 'Excel CSV (UTF-8 BOM) डाउनलोड हुआ।',
      polishDone: 'टेक्स्ट साफ़ और व्यवस्थित हो गया।',
      mergedDone: 'पीडीएफ सफलतापूर्वक मर्ज हुए।',
      splitDone: 'चुने हुए पृष्ठ निकाल लिए गए।',
      jpgsDone: 'सभी पृष्ठ JPG में बदल गए।',
      compressedDone: 'पीडीएफ सफलतापूर्वक कंप्रेस हुआ।',
      signedDone: 'हस्ताक्षरित पीडीएफ डाउनलोड हो गई।',
      historyCleared: 'हाल की हिस्ट्री साफ़ हो गई।',
      draftReset: 'सेव किया गया ड्राफ़्ट साफ़ हुआ।',
      copiedText: 'क्लिपबोर्ड पर कॉपी हुआ।',
      needText: 'कृपया पहले कुछ बोलें या लिखें।',
      needImage: 'कृपया पहले कोई दस्तावेज़ चित्र चुनें।',
      needContext: 'कृपया पहले दस्तावेज़ चित्र या टेक्स्ट संलग्न करें।',
      selectPdfFirst: 'कृपया पहले एक पीडीएफ फ़ाइल चुनें।',
      needTwoPages: 'सभी पृष्ठों पर लागू करने के लिए कम से कम 2 पृष्ठ जोड़ें।',
      under200Preset: 'पीडीएफ के लिए 200 KB से कम का प्रीसेट चालू हुआ।',
      apiError: 'एआई अनुरोध विफल रहा। कृपया फिर प्रयास करें।',
      apiKeyError: 'एआई सेवा कुंजी में समस्या है। Settings > Secrets जाँचें।',
      quotaError: 'सीमा पूरी हो गई है। कुछ देर बाद फिर कोशिश करें।',
      pdfReadError: 'पीडीएफ फ़ाइल पढ़ी नहीं जा सकी। जाँचें कि वह पासवर्ड-लॉक या खराब न हो।',
      examJpgDone: 'रीसाइज़ की गई JPG फ़ाइल डाउनलोड हो गई।',
      localDataCleared: 'लोकल हिस्ट्री, ड्राफ़्ट और वर्तमान स्कैन सेशन साफ़ कर दिए गए हैं।',
    },
    settings: {
      title: 'सेटिंग्स',
      subtitle: 'गोपनीयता नीति, उपयोग की शर्तें, न्यूनतम अनुमतियाँ और लोकल डेटा नियंत्रण।',
      backToApp: 'वापस जाएँ',
      footerLink: 'गोपनीयता नीति और शर्तें',
      sections: {
        legal: 'गोपनीयता नीति और शर्तें',
        permissions: 'अनुमतियाँ (Permissions)',
        general: 'प्राथमिकताएँ और डेटा',
      },
      general: {
        languageTitle: 'ऐप की भाषा',
        languageDesc: 'मेनू, बटन, अनुमति विवरण और नीति की भाषा चुनें।',
        themeTitle: 'थीम',
        themeDesc: 'हल्के (Light) या गहरे (Dark) मोड में बदलें।',
        lightMode: 'लाइट',
        darkMode: 'डार्क',
        dataTitle: 'लोकल डेटा साफ़ व रीसेट करें',
        dataDesc: 'इस ब्राउज़र में सहेजी गई हाल की एक्सपोर्ट हिस्ट्री के नाम, ऑटो-सेव OCR/अनुवाद/वॉइस ड्राफ़्ट, वर्तमान स्कैन पेज, AI चैट और सेशन हस्ताक्षर हट जाएँगे।',
        historyCountLabel: 'हिस्ट्री आइटम',
        scannedCountLabel: 'सक्रिय स्कैन पेज',
        signatureSavedLabel: 'सेशन हस्ताक्षर',
        savedYes: 'उपलब्ध',
        savedNo: 'कोई नहीं',
        prefsKeptNote: 'आपकी भाषा और थीम सेटिंग सुरक्षित रहेंगी। डिवाइस में पहले से डाउनलोड की गई फ़ाइलें नहीं हटेंगी।',
        clearBtn: 'लोकल डेटा साफ़ करें',
        confirmPrompt: 'क्या सभी हिस्ट्री, ड्राफ़्ट, स्कैन पेज और सेशन हस्ताक्षर हटाना चाहते हैं?',
        confirmBtn: 'हाँ, डेटा साफ़ करें',
        cancelBtn: 'रद्द करें',
      },
      permissions: {
        introTitle: 'न्यूनतम और आवश्यक अनुमतियाँ',
        introDesc: 'ClearDoc AI PDF केवल वही अनुमति माँगता है जो आपके द्वारा चुने गए फ़ीचर के लिए ज़रूरी है। बैकग्राउंड में कोई अनुमति नहीं माँगी जाती।',
        whyLabel: 'क्यों आवश्यक है',
        fallbackLabel: 'मना करने पर विकल्प',
        manageLabel: 'कैसे बदलें',
        onDemandTag: 'केवल उपयोग पर',
        networkTag: 'AI टूल के लिए',
        items: {
          camera: {
            name: 'कैमरा',
            why: 'ऐप के भीतर से दस्तावेज़, आईडी कार्ड, रसीद और हस्तलिखित हस्ताक्षर की फ़ोटो खींचने के लिए।',
            fallback: 'आप अभी भी अपनी गैलरी या फ़ाइल पिकर से मौजूदा फ़ोटो अपलोड कर सकते हैं।',
            manage: 'ब्राउज़र एड्रेस बार के लॉक/साइट आइकन → Permissions → Camera (या फ़ोन Settings → Apps → Browser / ClearDoc → Permissions)।',
          },
          files: {
            name: 'फ़ाइलें / फ़ोटो / स्टोरेज',
            why: 'केवल तब उपयोग होता है जब आप इमेज या PDF चुनते हैं, या बनाए गए PDF, JPG, CSV अथवा टेक्स्ट फ़ाइल डाउनलोड/सेव करते हैं।',
            fallback: 'ऐप अपने आप स्टोरेज नहीं पढ़ता; फ़ाइल न चुनने पर भी टाइपिंग और ड्रॉइंग टूल उपलब्ध रहते हैं।',
            manage: 'फ़ाइलें आपके डिवाइस के सिस्टम पिकर से चुनी जाती हैं। डाउनलोड स्थान ब्राउज़र सेटिंग्स से बदला जा सकता है।',
          },
          microphone: {
            name: 'माइक्रोफ़ोन',
            why: 'केवल वॉइस-टू-टेक्स्ट में Start दबाने पर अंग्रेज़ी, बांग्ला या हिन्दी बोलकर लिखने के लिए।',
            fallback: 'आप किसी भी समय एडिटर में सीधे टाइप या पेस्ट कर सकते हैं।',
            manage: 'ब्राउज़र साइट आइकन → Permissions → Microphone (या फ़ोन Settings → Apps → Browser / ClearDoc → Microphone)।',
          },
          internet: {
            name: 'इंटरनेट / नेटवर्क',
            why: 'AI सुविधाओं (ऑटो क्रॉप, OCR / स्कैन PDF से टेक्स्ट, अनुवाद, बिल/टैक्स CSV, एक्सप्लेनर, ऑटो-नाम, हस्ताक्षर क्षेत्र सहायता) और ऐप अपडेट के लिए।',
            fallback: 'एक बार लोड होने पर लोकल फ़िल्टर, मैनुअल क्रॉप, सीधा करना, प्राइवेसी रिडैक्ट, हस्ताक्षर ड्रॉइंग और PDF टूल ऑफ़लाइन भी चलते हैं।',
            manage: 'इसे अपने डिवाइस की Wi-Fi या मोबाइल डेटा सेटिंग्स से नियंत्रित करें।',
          },
          clipboard: {
            name: 'क्लिपबोर्ड',
            why: 'Copy Text, Copy Signature (पारदर्शी PNG) या Paste Signature दबाने पर उपयोग होता है।',
            fallback: 'यदि ब्राउज़र क्लिपबोर्ड रोकता है, तो पारदर्शी हस्ताक्षर अपने आप PNG के रूप में डाउनलोड होगा और टेक्स्ट मैनुअली कॉपी किया जा सकता है।',
            manage: 'ब्राउज़र साइट आइकन → Permissions → Clipboard से बदलें।',
          },
        },
        notUsedTitle: 'अनुमतियाँ जो कभी नहीं माँगी जातीं',
        notUsedDesc: 'आपकी गोपनीयता और वेबसाइट/प्ले स्टोर सुरक्षा के लिए यह ऐप निम्न में से किसी का उपयोग नहीं करता:',
        notUsedList: [
          'सटीक या अनुमानित लोकेशन (GPS)',
          'कॉन्टैक्ट्स या फ़ोनबुक',
          'कॉल लॉग या फ़ोन स्थिति',
          'SMS या टेक्स्ट संदेश',
          'बैकग्राउंड ट्रैकिंग या विज्ञापन आईडी',
          'ब्लूटूथ, NFC या मोशन सेंसर',
        ],
      },
      legal: {
        lastUpdatedLabel: 'अंतिम अपडेट',
        lastUpdatedDate: 'दिसंबर 2026',
        privacyTitle: 'गोपनीयता नीति (Privacy Policy)',
        privacyIntro: 'ClearDoc AI PDF Pro न्यूनतम डेटा उपयोग के सिद्धांत पर बनाया गया है। इसका उपयोग करने के लिए किसी खाते या लॉगिन की आवश्यकता नहीं है।',
        privacyPoints: [
          {
            heading: '1. आपकी चुनी हुई सामग्री',
            body: 'केवल वही सामग्री प्रोसेस की जाती है जिसे आप स्वयं किसी टूल में देते हैं: दस्तावेज़ या हस्ताक्षर की फ़ोटो, PDF फ़ाइलें, टाइप/पेस्ट किया गया टेक्स्ट, और वॉइस-टू-टेक्स्ट चालू रहने के दौरान बोला गया ऑडियो। आपके डिवाइस से कुछ भी स्वतः एकत्र नहीं किया जाता।',
          },
          {
            heading: '2. डिवाइस प्रोसेसिंग बनाम AI प्रोसेसिंग',
            body: 'इमेज फ़िल्टर, ब्राइटनेस/कंट्रास्ट, मैनुअल क्रॉप व टिल्ट, प्राइवेसी रिडैक्शन, PDF बनाना, मर्ज, स्प्लिट, कंप्रेस, PDF-से-JPG, एग्जाम फ़ोटो रीसाइज़ और हस्ताक्षर कैनवास ड्रॉइंग/सफ़ाई आपके ब्राउज़र में ही (लोकली) होते हैं। जब आप स्वयं किसी AI सुविधा का उपयोग करते हैं (ऑटो क्रॉप, OCR / स्कैन PDF टेक्स्ट, अनुवाद, बिल/टैक्स CSV, एक्सप्लेनर, ऑटो-नाम या हस्ताक्षर क्षेत्र सहायता), तो परिणाम तैयार करने के लिए उस चुनी हुई छवि या टेक्स्ट की संपीड़ित प्रति सुरक्षित HTTPS के माध्यम से AI सेवा को भेजी जाती है।',
          },
          {
            heading: '3. वॉइस इनपुट',
            body: 'वॉइस-टू-टेक्स्ट आपके ब्राउज़र की अंतर्निर्मित स्पीच रिकग्निशन सुविधा का उपयोग करता है और केवल रिकॉर्डिंग चालू रहने पर चलता है। Stop दबाते ही या टूल छोड़ते ही यह तुरंत बंद हो जाता है।',
          },
          {
            heading: '4. व्यक्तिगत डेटा की बिक्री नहीं',
            body: 'हम आपका व्यक्तिगत डेटा या दस्तावेज़ किसी तीसरे पक्ष को बेचते, किराए पर देते या साझा नहीं करते, और कोई विज्ञापन ट्रैकर उपयोग नहीं करते।',
          },
          {
            heading: '5. लोकल स्टोरेज और डेटा हटाना',
            body: 'केवल आपकी भाषा और थीम सेटिंग, हाल के एक्सपोर्ट का हल्का विवरण (फ़ाइल नाम, आकार, पृष्ठ संख्या — पूरी PDF फ़ाइल नहीं) और बिना सहेजे गए OCR, अनुवाद या वॉइस ड्राफ़्ट ब्राउज़र में सहेजे जाते हैं। आप नीचे या “प्राथमिकताएँ और डेटा” में जाकर इन्हें कभी भी साफ़ कर सकते हैं।',
          },
        ],
        clearDataInlineBtn: 'लोकल डेटा देखें या साफ़ करें',
        termsTitle: 'उपयोग की शर्तें और AI अस्वीकरण',
        termsIntro: 'ClearDoc AI PDF Pro का उपयोग करके आप इसके ज़िम्मेदार और क़ानूनी उपयोग से सहमत होते हैं।',
        termsPoints: [
          {
            heading: '1. वैध दस्तावेज़ उपयोग',
            body: 'आप जिन दस्तावेज़ों, फ़ोटो, हस्ताक्षरों या टेक्स्ट को प्रोसेस करते हैं उनकी पूरी ज़िम्मेदारी आपकी है। केवल वही सामग्री स्कैन, संपादित, अनुवाद, रिडैक्ट या हस्ताक्षरित करें जिसका स्वामित्व या अनुमति आपके पास हो। जालसाज़ी, धोखाधड़ी या किसी की गोपनीयता उल्लंघन के लिए ऐप का उपयोग न करें।',
          },
          {
            heading: '2. विज़ुअल हस्तलिखित हस्ताक्षर',
            body: 'हस्ताक्षर टूल आपके हस्तलिखित हस्ताक्षर की छवि को साफ़ करके पत्र या PDF पर लगाने में मदद करता है। यह कोई क्रिप्टोग्राफ़िक डिजिटल प्रमाणपत्र (जैसे DSC या Aadhaar eSign) नहीं है। जहाँ वैधानिक डिजिटल प्रमाणपत्र अनिवार्य है वहाँ इसका उपयोग न करें।',
          },
          {
            heading: '3. उपलब्धता और बैकअप',
            body: 'सक्रिय स्कैन सेशन अस्थायी रूप से ब्राउज़र मेमोरी में रहते हैं, इसलिए ब्राउज़र बंद करने या डेटा साफ़ करने से पहले महत्वपूर्ण PDF, CSV, इमेज या टेक्स्ट फ़ाइलें डाउनलोड कर लें। ऑफ़लाइन लोकल टूल लोड होने के बाद बिना इंटरनेट चलते हैं; AI सुविधाओं के लिए इंटरनेट आवश्यक है।',
          },
        ],
        aiNoticeTitle: 'महत्वपूर्ण AI सटीकता अस्वीकरण',
        aiNoticeBody: 'AI द्वारा निकाला गया टेक्स्ट (OCR), अनुवाद, बिल/टैक्स CSV तालिका, ऑटो-क्रॉप, फ़ाइल नाम सुझाव और व्याख्या स्वचालित रूप से बनते हैं और इनमें त्रुटियाँ हो सकती हैं — विशेषकर धुँधली फ़ोटो, हल्की स्याही, मुहर या हस्तलेखन में। क़ानूनी, चिकित्सा, वित्तीय, कर (Tax), बैंकिंग, शैक्षणिक या सरकारी दस्तावेज़ों में उपयोग से पहले परिणामों को स्वयं अवश्य जाँच लें।',
      },
    },
    pdfEditor: {
      buttonLabel: 'पीडीएफ एडिट',
      quickSub: 'टेक्स्ट, साइन, पेज व्यवस्थित व मर्ज (ऑफ़लाइन)',
      pickerTitle: 'पीडीएफ एडिट करें',
      pickerSubtitle: 'अपने डिवाइस से मौजूदा PDF चुनें या सीधे डॉक्यूमेंट लाइब्रेरी से सेव किया हुआ PDF खोलें।',
      chooseDeviceTitle: 'डिवाइस से PDF चुनें',
      chooseDeviceDesc: 'कोई भी .pdf फ़ाइल खोलें — पूरी तरह ऑफ़लाइन आपके डिवाइस पर एडिट होगा।',
      chooseDeviceBtn: 'PDF फ़ाइल चुनें',
      librarySectionTitle: 'डॉक्यूमेंट लाइब्रेरी से चुनें',
      libraryEmpty: 'आपकी डॉक्यूमेंट लाइब्रेरी में अभी कोई सेव PDF नहीं है। ClearDoc में बनाए या एडिट किए गए PDF यहाँ दिखेंगे।',
      openInEditor: 'एडिट',
      loadingDoc: 'PDF पेज लोड हो रहे हैं…',
      saveButton: 'एडिटेड PDF सेव करें',
      savingButton: 'सेव हो रहा है…',
      savedToast: 'एडिटेड PDF डाउनलोड और डॉक्यूमेंट लाइब्रेरी में सेव हो गया।',
      saveError: 'एडिटेड PDF सेव नहीं हो सका। कृपया फिर प्रयास करें।',
      loadError: 'यह PDF नहीं खुल सका। सुनिश्चित करें कि फ़ाइल क्षतिग्रस्त या पासवर्ड-लॉक नहीं है।',
      invalidPdfError: 'कृपया एक मान्य .pdf फ़ाइल चुनें।',
      fileUnavailable: 'यह पुरानी PDF एंट्री लोकल कैश में नहीं है। कृपया डिवाइस से फ़ाइल चुनें।',
      mergedToast: 'नए PDF पेज एडिटर में जुड़ गए।',
      undo: 'अनडू',
      redo: 'रीडू',
      tools: {
        editText: 'एडिट / कट',
        text: 'टेक्स्ट जोड़ें',
        draw: 'साइन / ड्रॉ',
        pages: 'पेज',
        merge: 'मर्ज PDF',
      },
      editTextPanel: {
        selectMode: 'टेक्स्ट चुनें',
        whiteoutBox: 'व्हाइटआउट बॉक्स',
        whiteoutBrush: 'इरेज़र ब्रश',
        selectHint: 'किसी भी शब्द पर टैप करें या खींचकर चुनें और हटाएँ या बदलें।',
        selectEmptyHint: 'स्कैन पेज — मिटाने के लिए व्हाइटआउट बॉक्स या इरेज़र ब्रश उपयोग करें।',
        whiteoutBoxHint: 'किसी शब्द या निशान पर बॉक्स खींचकर उसे साफ़ मिटाएँ।',
        whiteoutBrushHint: 'पेज के रंग से मिलाकर मिटाने के लिए ब्रश फेरें।',
        cutEraseBtn: 'कट / मिटाएँ',
        editReplaceBtn: 'एडिट / बदलें',
        brushSize: 'साइज़',
      },
      textPanel: {
        hint: 'पेज पर कहीं भी टैप करके टेक्स्ट रखें या टेक्स्ट बॉक्स जोड़ें।',
        addBtn: 'टेक्स्ट बॉक्स जोड़ें',
        placeholder: 'PDF पर रखने के लिए टेक्स्ट लिखें…',
        fontSize: 'साइज़',
        color: 'रंग',
        deleteSelected: 'बॉक्स हटाएँ',
        dragHint: 'खिसकाने के लिए खींचें · आकार के लिए कोने खींचें',
        weight: 'मोटाई',
        normal: 'सामान्य',
        bold: 'बोल्ड',
        fontStyle: 'फ़ॉन्ट',
        sans: 'Sans',
        serif: 'Serif',
        mono: 'Mono',
        bgFill: 'बैकग्राउंड',
        bgNone: 'कोई नहीं',
      },
      drawPanel: {
        hint: 'नीचे पेज पर सीधे अपना हस्ताक्षर या नोट्स ड्रॉ करें।',
        color: 'स्याही',
        strokeSize: 'मोटाई',
        thin: 'पतला',
        medium: 'मध्यम',
        bold: 'मोटा',
        undo: 'अनडू',
        clearPage: 'पेज साफ़ करें',
      },
      pagesPanel: {
        title: 'पेज मैनेज करें',
        hint: 'सेव करने से पहले पेज घुमाएँ, क्रम बदलें या हटाएँ।',
        rotate: '90° घुमाएँ',
        moveEarlier: 'बाएँ ले जाएँ',
        moveLater: 'दाएँ ले जाएँ',
        deletePage: 'हटाएँ',
        cannotDeleteLast: 'कम से कम एक पेज ज़रूरी है।',
        doneViewing: 'पेज पर लौटें',
      },
      mergePanel: {
        title: 'दूसरा PDF मर्ज करें',
        desc: 'इस दस्तावेज़ के अंत में किसी अन्य PDF फ़ाइल के पेज जोड़ें।',
        appendDeviceBtn: 'डिवाइस से PDF जोड़ें',
        appendLibraryTitle: 'या डॉक्यूमेंट लाइब्रेरी से जोड़ें',
        noLibraryPdfs: 'डॉक्यूमेंट लाइब्रेरी में कोई अन्य सेव PDF उपलब्ध नहीं है।',
        appending: 'PDF जुड़ रहा है…',
        appendBtn: 'जोड़ें',
      },
    },
  },
};
