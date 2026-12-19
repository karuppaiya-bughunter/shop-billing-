import React, { useState } from 'react';
import { Delete, Keyboard, Languages, RotateCcw, Space, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTamilKeyboard } from '../../context/TamilKeyboardContext';
import { VoiceInputButton } from './VoiceInputButton';

const VOWELS = ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ', 'ஃ'];

const CONSONANTS = [
  'க',
  'ங',
  'ச',
  'ஞ',
  'ட',
  'ண',
  'த',
  'ந',
  'ப',
  'ம',
  'ய',
  'ர',
  'ல',
  'வ',
  'ழ',
  'ள',
  'ற',
  'ன',
];

const GRANTHA = ['ஜ', 'ஷ', 'ஸ', 'ஹ', 'க்ஷ', 'ஸ்ரீ'];

const VOWEL_SIGNS: Array<{ sign: string; label: string }> = [
  { sign: '்', label: 'க்' },
  { sign: 'ா', label: 'கா' },
  { sign: 'ி', label: 'கி' },
  { sign: 'ீ', label: 'கீ' },
  { sign: 'ு', label: 'கு' },
  { sign: 'ூ', label: 'கூ' },
  { sign: 'ெ', label: 'கெ' },
  { sign: 'ே', label: 'கே' },
  { sign: 'ை', label: 'கை' },
  { sign: 'ொ', label: 'கொ' },
  { sign: 'ோ', label: 'கோ' },
  { sign: 'ௌ', label: 'கௌ' },
];

const TAMIL_NUMBERS = ['௦', '௧', '௨', '௩', '௪', '௫', '௬', '௭', '௮', '௯'];
const STANDARD_NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const SYMBOLS = ['-', '/', '.', ',', '(', ')', '×', '₹', '%', '"', ':'];

export function TamilVirtualKeyboard() {
  const {
    isOpen,
    closeKeyboard,
    insertText,
    backspace,
    clearInput,
    activeFieldLabel,
    translitMode,
    setTranslitMode,
    isActiveFieldTranslit,
    liveTranslit,
    applyTranslitCandidate,
    convertActiveFieldToTamil,
    getActiveTarget,
  } = useTamilKeyboard();
  const { lang, t } = useLanguage();
  const [selectedBase, setSelectedBase] = useState<string>('க');
  const [showDigitsMode, setShowDigitsMode] = useState<'tamil' | 'latin'>('latin');

  const preventBlur = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  if (!isOpen) {
    if (!liveTranslit || liveTranslit.candidates.length === 0) return null;
    return (
      <div
        data-testid="tamil-translit-bar"
        data-translit-control="true"
        className="fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-full border border-blue-300 bg-white/95 px-3 py-1.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
            <Languages className="h-3.5 w-3.5" />
            <span>"{liveTranslit.word}" →</span>
          </span>
          {liveTranslit.candidates.map((cand, idx) => (
            <button
              key={cand}
              type="button"
              data-translit-control="true"
              onMouseDown={preventBlur}
              onClick={() => applyTranslitCandidate(cand)}
              className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                idx === 0
                  ? 'bg-blue-700 text-white hover:bg-blue-800'
                  : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {cand}
            </button>
          ))}
          <button
            type="button"
            data-translit-control="true"
            onMouseDown={preventBlur}
            onClick={() => applyTranslitCandidate(liveTranslit.word)}
            className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
          >
            {liveTranslit.word} (EN)
          </button>
          <span className="hidden sm:inline text-[11px] text-slate-400">
            ({lang === 'ta' ? 'Space = மாற்று' : 'Press Space'})
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="tamil-virtual-keyboard"
      role="region"
      aria-label={t('tamilKeyboard')}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-300 bg-white/95 shadow-2xl backdrop-blur-md"
    >
      <div className="mx-auto max-w-5xl p-2 sm:p-3">
        {/* Header bar */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
            <Keyboard className="h-4 w-4 text-blue-700" />
            <span>{t('tamilKeyboard')}</span>
            {activeFieldLabel && (
              <span className="hidden sm:inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
                {activeFieldLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-translit-control="true"
              onMouseDown={preventBlur}
              onClick={() =>
                setTranslitMode(translitMode === 'on' ? 'auto' : translitMode === 'auto' ? 'off' : 'on')
              }
              title="Toggle English-to-Tamil phonetic typing mode"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-semibold ${
                translitMode === 'on'
                  ? 'border-blue-600 bg-blue-700 text-white'
                  : translitMode === 'auto'
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>
                En→த:{' '}
                {translitMode === 'on'
                  ? 'ON'
                  : translitMode === 'auto'
                  ? isActiveFieldTranslit
                    ? 'Auto (ON)'
                    : 'Auto'
                  : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              data-translit-control="true"
              onMouseDown={preventBlur}
              onClick={convertActiveFieldToTamil}
              title="Convert all English/Tanglish words in active input to Tamil"
              className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">En→தமிழ்</span>
            </button>
            <VoiceInputButton
              defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
              getTargetInput={getActiveTarget}
              size="sm"
            />
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => setShowDigitsMode((m) => (m === 'tamil' ? 'latin' : 'tamil'))}
              className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {showDigitsMode === 'tamil' ? '123' : '௧௨௩'}
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={closeKeyboard}
              aria-label={t('hideKeyboard')}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('hideKeyboard')}</span>
            </button>
          </div>
        </div>

        {/* Live English -> Tamil candidate strip while typing inside open keyboard */}
        {liveTranslit && liveTranslit.candidates.length > 0 && (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs">
            <span className="font-semibold text-blue-800">
              En→த ({liveTranslit.word}):
            </span>
            {liveTranslit.candidates.map((cand, idx) => (
              <button
                key={cand}
                type="button"
                data-translit-control="true"
                onMouseDown={preventBlur}
                onClick={() => applyTranslitCandidate(cand)}
                className={`rounded px-2 py-0.5 font-semibold ${
                  idx === 0
                    ? 'bg-blue-700 text-white'
                    : 'border border-blue-200 bg-white text-slate-800 hover:bg-blue-100'
                }`}
              >
                {cand}
              </button>
            ))}
          </div>
        )}

        {/* Uyirmei quick combination strip for the last tapped consonant */}
        <div className="mb-1.5 flex items-center gap-1 overflow-x-auto pb-1">
          <span className="shrink-0 rounded bg-blue-50 px-1.5 py-1 text-[11px] font-semibold text-blue-800">
            உயிர்மெய் ({selectedBase}):
          </span>
          {VOWEL_SIGNS.map((vs) => {
            const combo = `${selectedBase}${vs.sign}`;
            return (
              <button
                key={vs.sign}
                type="button"
                onMouseDown={preventBlur}
                onClick={() => insertText(vs.sign)}
                title={`Add ${vs.sign} (${combo})`}
                className="min-w-[2.1rem] shrink-0 rounded border border-blue-200 bg-blue-50/70 px-1.5 py-1 text-sm font-semibold text-blue-900 hover:bg-blue-100 active:bg-blue-200"
              >
                {combo}
              </button>
            );
          })}
        </div>

        {/* Vowels row */}
        <div className="mb-1.5 grid grid-cols-7 sm:grid-cols-13 gap-1">
          {VOWELS.map((ch) => (
            <button
              key={ch}
              type="button"
              onMouseDown={preventBlur}
              onClick={() => insertText(ch)}
              className="rounded border border-slate-300 bg-amber-50/70 py-1.5 text-sm font-semibold text-slate-900 hover:bg-amber-100 active:bg-amber-200"
            >
              {ch}
            </button>
          ))}
        </div>

        {/* Consonants + Grantha */}
        <div className="mb-1.5 grid grid-cols-6 sm:grid-cols-12 gap-1">
          {[...CONSONANTS, ...GRANTHA].map((ch) => (
            <button
              key={ch}
              type="button"
              onMouseDown={preventBlur}
              onClick={() => {
                setSelectedBase(ch);
                insertText(ch);
              }}
              className="rounded border border-slate-300 bg-slate-50 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-200 active:bg-slate-300"
            >
              {ch}
            </button>
          ))}
        </div>

        {/* Numbers + Symbols + Controls */}
        <div className="flex flex-wrap items-center gap-1">
          {(showDigitsMode === 'tamil' ? TAMIL_NUMBERS : STANDARD_NUMBERS).map((num) => (
            <button
              key={num}
              type="button"
              onMouseDown={preventBlur}
              onClick={() => insertText(num)}
              className="min-w-[2rem] flex-1 sm:flex-none rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              {num}
            </button>
          ))}

          {SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              onMouseDown={preventBlur}
              onClick={() => insertText(sym)}
              className="min-w-[1.8rem] rounded border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              {sym}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={() => insertText(' ')}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Space className="h-3.5 w-3.5" />
              <span>Space</span>
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={backspace}
              aria-label="Backspace"
              className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              <Delete className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Backspace</span>
            </button>
            <button
              type="button"
              onMouseDown={preventBlur}
              onClick={clearInput}
              aria-label="Clear"
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
