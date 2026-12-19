import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechLangCode = 'ta-IN' | 'en-IN';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Normalize speech transcript and strip trailing auto-punctuation added by Chrome/Edge (e.g., "Switch." -> "Switch")
 * while keeping internal decimal points like "1.5 mm" intact.
 */
export function cleanSpeechTranscript(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .replace(/[.,!?।॥;:\s]+$/g, '')
    .trim();
}

// Track global active recognition so starting a second microphone cleanly stops the first
let activeGlobalStopper: (() => void) | null = null;

export function mapSpeechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Allow microphone access in browser settings.';
    case 'no-speech':
      return 'குரல் கேட்கவில்லை — மீண்டும் பேசவும் / No speech detected, please try again.';
    case 'audio-capture':
      return 'No microphone device found on this system.';
    case 'network':
      return 'Voice recognition requires internet connection in Chrome/Edge.';
    case 'aborted':
      return '';
    default:
      return `Voice input error (${code}). Please try again.`;
  }
}

export interface UseSpeechRecognitionOptions {
  initialLang?: SpeechLangCode;
  onInterim?: (text: string, alternatives: string[]) => void;
  onFinal?: (text: string, alternatives: string[]) => void;
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { initialLang = 'ta-IN', onInterim, onFinal } = options;
  const [speechLang, setSpeechLang] = useState<SpeechLangCode>(initialLang);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [error, setError] = useState('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onInterimRef = useRef(onInterim);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onInterimRef.current = onInterim;
    onFinalRef.current = onFinal;
  }, [onInterim, onFinal]);

  const isSupported = Boolean(getSpeechRecognitionCtor());

  const stop = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const start = useCallback(
    (overrideLang?: SpeechLangCode) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError('Voice input requires Google Chrome or Microsoft Edge.');
        return;
      }

      if (activeGlobalStopper && activeGlobalStopper !== stop) {
        activeGlobalStopper();
      }
      if (recognitionRef.current) {
        stop();
        return;
      }

      const activeLang = overrideLang || speechLang;
      setError('');
      setInterimText('');
      setAlternatives([]);

      const recognition = new Ctor();
      recognition.lang = activeLang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognitionRef.current = recognition;
      activeGlobalStopper = stop;

      let committedFinal = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalStr = '';
        let interimStr = '';
        const altSet: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const primaryTranscript = cleanSpeechTranscript(result[0]?.transcript || '');
          if (result.isFinal) {
            finalStr = finalStr ? `${finalStr} ${primaryTranscript}` : primaryTranscript;
            for (let j = 0; j < result.length; j++) {
              const altText = cleanSpeechTranscript(result[j]?.transcript || '');
              if (altText && !altSet.includes(altText)) altSet.push(altText);
            }
          } else {
            interimStr = interimStr ? `${interimStr} ${primaryTranscript}` : primaryTranscript;
          }
        }

        const cleanedFinal = cleanSpeechTranscript(finalStr);
        const cleanedInterim = cleanSpeechTranscript(interimStr);

        if (cleanedFinal) {
          committedFinal = true;
          setInterimText('');
          setAlternatives(altSet);
          onFinalRef.current?.(cleanedFinal, altSet);
        } else if (cleanedInterim) {
          setInterimText(cleanedInterim);
          onInterimRef.current?.(cleanedInterim, []);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const msg = mapSpeechErrorMessage(event.error);
        if (msg) setError(msg);
        setIsListening(false);
        setInterimText('');
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText('');
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (activeGlobalStopper === stop) {
          activeGlobalStopper = null;
        }
        if (!committedFinal) {
          onInterimRef.current?.('', []);
        }
      };

      try {
        recognition.start();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to start voice input');
        setIsListening(false);
        recognitionRef.current = null;
      }
    },
    [speechLang, stop]
  );

  const toggle = useCallback(
    (overrideLang?: SpeechLangCode) => {
      if (isListening) stop();
      else start(overrideLang);
    },
    [isListening, start, stop]
  );

  return {
    isSupported,
    isListening,
    speechLang,
    setSpeechLang,
    interimText,
    alternatives,
    error,
    clearError: () => setError(''),
    start,
    stop,
    toggle,
  };
}
