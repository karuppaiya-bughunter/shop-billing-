import React, { useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { SpeechLangCode, useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { TextInputElement, useTamilKeyboard } from '../../context/TamilKeyboardContext';

interface VoiceInputButtonProps {
  defaultVoiceLang?: SpeechLangCode;
  onResult?: (transcript: string, langUsed: SpeechLangCode) => void;
  getTargetInput?: () => TextInputElement | null;
  replaceOnResult?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  showLangToggle?: boolean;
}

export function VoiceInputButton({
  defaultVoiceLang = 'ta-IN',
  onResult,
  getTargetInput,
  replaceOnResult = false,
  className = '',
  size = 'sm',
  showLangToggle = true,
}: VoiceInputButtonProps) {
  const { insertAtElementCursor } = useTamilKeyboard();
  const [voiceLang, setVoiceLang] = useState<SpeechLangCode>(defaultVoiceLang);
  const [lastSpokenNote, setLastSpokenNote] = useState('');

  useEffect(() => {
    setVoiceLang(defaultVoiceLang);
  }, [defaultVoiceLang]);

  const {
    isSupported,
    isListening,
    setSpeechLang,
    interimText,
    error,
    clearError,
    toggle,
  } = useSpeechRecognition({
    initialLang: voiceLang,
    onFinal: (finalText) => {
      if (!finalText) return;
      setLastSpokenNote(finalText);
      if (onResult) {
        onResult(finalText, voiceLang);
      } else if (getTargetInput) {
        const el = getTargetInput();
        if (el) insertAtElementCursor(el, finalText, replaceOnResult);
      }
      setTimeout(() => setLastSpokenNote(''), 2500);
    },
  });

  useEffect(() => {
    setSpeechLang(voiceLang);
  }, [voiceLang, setSpeechLang]);

  const handleToggleLang = (e: React.MouseEvent) => {
    e.preventDefault();
    clearError();
    const next: SpeechLangCode = voiceLang === 'ta-IN' ? 'en-IN' : 'ta-IN';
    setVoiceLang(next);
  };

  const btnPad = size === 'md' ? 'px-2.5 py-2 text-xs' : 'px-1.5 py-1 text-[11px]';

  return (
    <div className={`relative inline-flex items-center gap-1 ${className}`}>
      {showLangToggle && (
        <button
          type="button"
          data-translit-control="true"
          disabled={!isSupported || isListening}
          onClick={handleToggleLang}
          title={
            voiceLang === 'ta-IN'
              ? 'Voice language: Tamil (click to switch to English)'
              : 'Voice language: English (click to switch to Tamil)'
          }
          className={`rounded border font-bold transition-colors disabled:opacity-50 ${btnPad} ${
            voiceLang === 'ta-IN'
              ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          {voiceLang === 'ta-IN' ? 'த' : 'EN'}
        </button>
      )}

      <button
        type="button"
        data-translit-control="true"
        disabled={!isSupported}
        onClick={() => {
          clearError();
          toggle(voiceLang);
        }}
        aria-label={
          isListening
            ? 'Stop voice input'
            : `Voice input (${voiceLang === 'ta-IN' ? 'Tamil' : 'English'})`
        }
        title={
          !isSupported
            ? 'Voice input requires Chrome or Edge'
            : isListening
            ? 'Listening... Click to stop'
            : `Speak in ${voiceLang === 'ta-IN' ? 'Tamil (தமிழ்)' : 'English'}`
        }
        className={`inline-flex items-center gap-1 rounded border transition-all disabled:cursor-not-allowed disabled:opacity-40 ${btnPad} ${
          isListening
            ? 'animate-pulse border-rose-500 bg-rose-600 text-white shadow-sm'
            : 'border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700'
        }`}
      >
        {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        {size === 'md' && (
          <span className="font-semibold">
            {isListening ? (voiceLang === 'ta-IN' ? 'கேட்கிறது...' : 'Listening...') : 'Mic'}
          </span>
        )}
      </button>

      {(isListening || interimText || error || lastSpokenNote) && (
        <div
          role="status"
          className={`absolute right-0 top-full z-40 mt-1.5 min-w-[200px] max-w-xs rounded-lg border px-2.5 py-1.5 text-xs shadow-lg ${
            error
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : isListening
              ? 'border-blue-200 bg-blue-50 text-blue-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {error ? (
            <div className="flex items-start justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                className="font-bold text-rose-700 hover:underline"
              >
                ×
              </button>
            </div>
          ) : isListening ? (
            <div>
              <span className="font-semibold">
                {voiceLang === 'ta-IN' ? 'தமிழ் பேசுங்கள்: ' : 'Speak English: '}
              </span>
              <span className="italic">{interimText || '...'}</span>
            </div>
          ) : (
            <span>✓ {lastSpokenNote}</span>
          )}
        </div>
      )}
    </div>
  );
}
