export type AppLanguage = 'en' | 'bn' | 'hi';

export type MainTab = 'scan' | 'pdf2text' | 'signature' | 'pdf' | 'ai' | 'voice' | 'settings';

export type SettingsSection = 'legal' | 'permissions' | 'general';

export type PdfSubTab = 'create' | 'toolkit' | 'resizer';

export type AiToolTab = 'ocr' | 'translate' | 'table' | 'chat';

export type FilterMode = 'original' | 'magic' | 'bw' | 'crisp' | 'grayscale' | 'vivid';

export type RedactMode = 'black' | 'blur';

export interface CropRect {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
}

export interface RedactionBox {
  id: string;
  x: number; // normalized 0..1 relative to rotated & cropped image
  y: number;
  w: number;
  h: number;
  mode: RedactMode;
}

export interface ScannedPage {
  id: string;
  name: string;
  originalUrl: string;
  processedUrl: string;
  rotation: number; // 0 | 90 | 180 | 270
  tilt: number; // -15..15
  crop: CropRect;
  filter: FilterMode;
  bwSensitivity: number; // 0..100 (default 50; higher preserves fainter text in Pro B&W)
  brightness: number; // -50..50
  contrast: number; // -50..50
  sharpness: number; // 0..100
  redactions: RedactionBox[];
}

export type PageSizeOption = 'a4' | 'letter' | 'fit';
export type OrientationOption = 'portrait' | 'landscape';
export type MarginOption = 'none' | 'small' | 'normal';
export type TargetKbOption = 'original' | '500' | '200' | '100';
export type StampOption = 'none' | 'PAID' | 'APPROVED' | 'CONFIDENTIAL' | 'VERIFIED';

export type SignaturePresetPosition = 'bottom-right' | 'bottom-left' | 'bottom-center' | 'custom';
export type SignaturePageTarget = 'last' | 'first' | 'all' | 'specific';

export interface SignaturePlacement {
  preset: SignaturePresetPosition;
  /** Normalized horizontal center (0..1) relative to page width (used when preset is 'custom') */
  x: number;
  /** Normalized vertical center (0..1) relative to page height (used when preset is 'custom') */
  y: number;
  /** Signature width as a fraction of page width (0.10..0.60) */
  widthRatio: number;
  /** Which PDF page(s) receive the signature */
  pageTarget: SignaturePageTarget;
  /** 1-based page number when pageTarget is 'specific' */
  pageNumber: number;
}

export interface PdfCreateSettings {
  fileName: string;
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  margin: MarginOption;
  pageNumbers: boolean;
  targetKb: TargetKbOption;
  password: string;
  stamp: StampOption;
  watermark: string;
  signatureDataUrl: string | null;
  signaturePlacement?: SignaturePlacement;
  qrText: string;
  qrDataUrl: string | null;
}

export interface HistoryItem {
  id: string;
  name: string;
  sizeBytes: number;
  pages: number;
  createdAt: string;
  source: 'scan' | 'idcard' | 'merge' | 'split' | 'compress' | 'ocr' | 'translate' | 'voice' | 'edited';
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'error' | 'info';
}

export interface ExtractedTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
}
