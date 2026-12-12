import { useState, useRef, useCallback, useEffect } from 'react';

export type VoiceLangCode = 'en-IN' | 'bn-IN' | 'hi-IN';
export type VoiceErrorCode = 'unsupported' | 'denied' | 'other' | null;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function normalizeToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .normalize('NFC')
    .replace(/^[\s.,!?;:'"()[\]{}।॥-]+|[\s.,!?;:'"()[\]{}।॥-]+$/g, '');
}

/**
 * Removes adjacent repeated words and 2-6 word phrases in a Unicode-safe way
 * (works cleanly for Bengali, Hindi, and English where ASCII \b does not apply).
 */
export function deduplicateAdjacentSpeech(text: string): string {
  const normalized = text.replace(/[ \t]+/g, ' ').trim();
  if (!normalized) return '';

  let tokens = normalized.split(' ').filter(Boolean);

  // Collapse repeated adjacent n-grams from length 1 up to 6
  let changed = true;
  let passes = 0;
  while (changed && passes < 4) {
    changed = false;
    passes++;
    for (let n = 1; n <= 6; n++) {
      if (tokens.length < n * 2) break;
      const out: string[] = [];
      let i = 0;
      while (i < tokens.length) {
        if (out.length >= n && i + n <= tokens.length) {
          let matches = true;
          for (let k = 0; k < n; k++) {
            if (normalizeToken(out[out.length - n + k]) !== normalizeToken(tokens[i + k])) {
              matches = false;
              break;
            }
          }
          if (matches) {
            i += n;
            changed = true;
            continue;
          }
        }
        out.push(tokens[i]);
        i++;
      }
      tokens = out;
    }
  }

  return tokens.join(' ').trim();
}

/**
 * Merges a newly finalized speech chunk onto existing text while preserving earlier lines,
 * stripping overlapping suffix/prefix fragments (common on Android Chrome continuous dictation),
 * and collapsing adjacent repeated words or phrases.
 */
export function mergeCommittedSpeech(previous: string, incomingFinal: string): string {
  const cleanedIncoming = deduplicateAdjacentSpeech(incomingFinal);
  if (!cleanedIncoming) return previous;

  const trimmedPrev = previous.trimEnd();
  if (!trimmedPrev) return cleanedIncoming;

  const lastNewlineIdx = trimmedPrev.lastIndexOf('\n');
  const earlierLines = lastNewlineIdx >= 0 ? trimmedPrev.slice(0, lastNewlineIdx + 1) : '';
  const activeLine = (lastNewlineIdx >= 0 ? trimmedPrev.slice(lastNewlineIdx + 1) : trimmedPrev).trim();

  if (!activeLine) {
    return `${earlierLines}${cleanedIncoming}`;
  }

  const prevTokens = activeLine.split(/\s+/).filter(Boolean);
  const nextTokens = cleanedIncoming.split(/\s+/).filter(Boolean);

  // If the incoming chunk is already fully contained at the tail of the active line, skip it
  const maxOverlap = Math.min(prevTokens.length, nextTokens.length, 16);
  let overlap = 0;
  for (let len = maxOverlap; len >= 1; len--) {
    let matches = true;
    for (let k = 0; k < len; k++) {
      if (
        normalizeToken(prevTokens[prevTokens.length - len + k]) !==
        normalizeToken(nextTokens[k])
      ) {
        matches = false;
        break;
      }
    }
    if (matches) {
      overlap = len;
      break;
    }
  }

  const appendedTokens = nextTokens.slice(overlap);
  if (appendedTokens.length === 0) return trimmedPrev;

  const mergedLine = deduplicateAdjacentSpeech([...prevTokens, ...appendedTokens].join(' '));
  return `${earlierLines}${mergedLine}`;
}

export function useTriLingualVoiceInput(
  initialText: string | (() => string) = '',
  initialLang: VoiceLangCode = 'bn-IN'
) {
  const [lang, setLang] = useState<VoiceLangCode>(initialLang);
  const [isListening, setIsListening] = useState(false);
  const [committedText, setCommittedText] = useState(initialText);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<VoiceErrorCode>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const lastCommittedChunkRef = useRef<string>('');
  const interimTextRef = useRef<string>('');
  const restartTimerRef = useRef<number | null>(null);

  const clearRestartTimer = () => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    clearRestartTimer();
    const active = recognitionRef.current;
    recognitionRef.current = null;
    setIsListening(false);
    const pendingInterim = interimTextRef.current.trim();
    interimTextRef.current = '';
    setInterimText('');
    if (pendingInterim) {
      setCommittedText((prev) => mergeCommittedSpeech(prev, pendingInterim));
    }
    try {
      active?.stop();
    } catch {
      // ignore stop errors
    }
  }, []);

  const startListening = useCallback(
    (selectedLang?: VoiceLangCode): boolean => {
      const targetLang = selectedLang ?? lang;
      if (selectedLang) {
        setLang(selectedLang);
      }

      setError(null);
      setErrorCode(null);
      clearRestartTimer();

      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
          .SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
          }
        ).webkitSpeechRecognition;

      if (!SpeechRec) {
        setErrorCode('unsupported');
        setError('Voice recognition is not supported in this browser. Try Chrome.');
        return false;
      }

      // Abort any previous recognition session and detach ref so its late events are ignored
      const prevRec = recognitionRef.current;
      recognitionRef.current = null;
      if (prevRec) {
        try {
          prevRec.abort();
        } catch {
          // ignore
        }
      }

      const recognition = new SpeechRec();
      recognition.lang = targetLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      lastCommittedChunkRef.current = '';

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (recognitionRef.current !== recognition) return;

        let finalBatch = '';
        let interimBatch = '';

        // Read strictly from event.resultIndex onward so earlier results are never re-appended
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res?.[0]?.transcript?.trim() || '';
          if (!transcript) continue;

          if (res.isFinal) {
            finalBatch += (finalBatch ? ' ' : '') + transcript;
          } else {
            interimBatch += (interimBatch ? ' ' : '') + transcript;
          }
        }

        if (finalBatch) {
          const cleanedFinal = deduplicateAdjacentSpeech(finalBatch);
          if (
            cleanedFinal &&
            normalizeToken(cleanedFinal) !== normalizeToken(lastCommittedChunkRef.current)
          ) {
            lastCommittedChunkRef.current = cleanedFinal;
            setCommittedText((prev) => mergeCommittedSpeech(prev, cleanedFinal));
          }
        }

        const cleanedInterim = interimBatch ? deduplicateAdjacentSpeech(interimBatch) : '';
        interimTextRef.current = cleanedInterim;
        setInterimText(cleanedInterim);
      };

      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        const code = event?.error || '';
        if (code === 'no-speech' || code === 'aborted') {
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setErrorCode('denied');
          setError('Microphone permission denied. Please allow access and try again.');
        } else {
          setErrorCode('other');
          setError(`Microphone error: ${code || 'unknown'}`);
        }
        shouldKeepListeningRef.current = false;
        recognitionRef.current = null;
        setIsListening(false);
        interimTextRef.current = '';
        setInterimText('');
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        const pendingInterim = interimTextRef.current.trim();
        interimTextRef.current = '';
        setInterimText('');
        if (pendingInterim) {
          setCommittedText((prev) => mergeCommittedSpeech(prev, pendingInterim));
        }

        if (shouldKeepListeningRef.current) {
          // Brief pause prevents Android Chrome from re-delivering the trailing final buffer
          restartTimerRef.current = window.setTimeout(() => {
            if (!shouldKeepListeningRef.current || recognitionRef.current !== recognition) return;
            try {
              recognition.start();
            } catch {
              shouldKeepListeningRef.current = false;
              recognitionRef.current = null;
              setIsListening(false);
            }
          }, 120);
        } else {
          recognitionRef.current = null;
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      shouldKeepListeningRef.current = true;
      setIsListening(true);

      try {
        recognition.start();
        return true;
      } catch (err: unknown) {
        shouldKeepListeningRef.current = false;
        recognitionRef.current = null;
        setIsListening(false);
        setErrorCode('denied');
        setError(err instanceof Error ? err.message : 'Could not start microphone.');
        return false;
      }
    },
    [lang]
  );

  const changeLanguage = useCallback(
    (nextLang: VoiceLangCode) => {
      setLang(nextLang);
      lastCommittedChunkRef.current = '';
      if (shouldKeepListeningRef.current) {
        startListening(nextLang);
      }
    },
    [startListening]
  );

  const clearText = useCallback(() => {
    lastCommittedChunkRef.current = '';
    interimTextRef.current = '';
    setCommittedText('');
    setInterimText('');
    setError(null);
    setErrorCode(null);
  }, []);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      clearRestartTimer();
      const active = recognitionRef.current;
      recognitionRef.current = null;
      try {
        active?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const setManualText = useCallback((val: string) => {
    interimTextRef.current = '';
    setInterimText('');
    lastCommittedChunkRef.current = '';
    setCommittedText(val);
  }, []);

  const displayText = interimText ? mergeCommittedSpeech(committedText, interimText) : committedText;

  return {
    lang,
    isListening,
    committedText,
    interimText,
    displayText,
    error,
    errorCode,
    startListening,
    stopListening,
    changeLanguage,
    clearText,
    setManualText,
  };
}
