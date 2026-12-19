import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getActiveLatinWordAtCursor,
  getTamilTransliterationCandidates,
  transliteratePhraseToTamil,
} from '../utils/tamilTransliterate';

export type TextInputElement = HTMLInputElement | HTMLTextAreaElement;
export type TranslitMode = 'auto' | 'on' | 'off';

export interface LiveTranslitState {
  word: string;
  candidates: string[];
  start: number;
  end: number;
}

interface TamilKeyboardContextValue {
  isOpen: boolean;
  openKeyboard: (target?: TextInputElement | null) => void;
  closeKeyboard: () => void;
  toggleKeyboard: () => void;
  insertText: (text: string) => void;
  backspace: () => void;
  clearInput: () => void;
  activeFieldLabel: string;
  translitMode: TranslitMode;
  setTranslitMode: (mode: TranslitMode) => void;
  isActiveFieldTranslit: boolean;
  liveTranslit: LiveTranslitState | null;
  applyTranslitCandidate: (replacement: string, appendSpace?: boolean) => void;
  convertActiveFieldToTamil: () => void;
  getActiveTarget: () => TextInputElement | null;
  insertAtElementCursor: (el: TextInputElement, text: string, replaceWhole?: boolean) => void;
}

const TamilKeyboardContext = createContext<TamilKeyboardContextValue | undefined>(undefined);

function isEditableTextElement(el: EventTarget | null): el is TextInputElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const allowedTypes = ['text', 'search', 'url', 'tel'];
    return allowedTypes.includes(el.type || 'text') && !el.readOnly && !el.disabled;
  }
  return false;
}

export function setNativeInputValue(el: TextInputElement, nextValue: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function TamilKeyboardProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeFieldLabel, setActiveFieldLabel] = useState('');
  const [translitMode, setTranslitModeState] = useState<TranslitMode>(() => {
    const saved = localStorage.getItem('epc_translit_mode');
    return saved === 'on' || saved === 'off' || saved === 'auto' ? saved : 'auto';
  });
  const [isActiveFieldTranslit, setIsActiveFieldTranslit] = useState(false);
  const [liveTranslit, setLiveTranslit] = useState<LiveTranslitState | null>(null);

  const activeElementRef = useRef<TextInputElement | null>(null);
  const translitModeRef = useRef<TranslitMode>(translitMode);
  const liveTranslitRef = useRef<LiveTranslitState | null>(null);

  useEffect(() => {
    translitModeRef.current = translitMode;
    localStorage.setItem('epc_translit_mode', translitMode);
  }, [translitMode]);

  useEffect(() => {
    liveTranslitRef.current = liveTranslit;
  }, [liveTranslit]);

  const setTranslitMode = useCallback((mode: TranslitMode) => {
    setTranslitModeState(mode);
    const el = activeElementRef.current;
    if (el && document.contains(el)) {
      const noTranslit = el.dataset.noTranslit === 'true';
      const isTaField = el.dataset.tamilInput === 'true';
      const active = !noTranslit && (mode === 'on' || (mode === 'auto' && isTaField));
      setIsActiveFieldTranslit(active);
      if (!active) setLiveTranslit(null);
    }
  }, []);

  const shouldTransliterate = useCallback((el: TextInputElement | null): boolean => {
    if (!el) return false;
    if (el.dataset.noTranslit === 'true') return false;
    const mode = translitModeRef.current;
    if (mode === 'off') return false;
    if (mode === 'on') return true;
    return el.dataset.tamilInput === 'true';
  }, []);

  const updateLiveStateForElement = useCallback(
    (el: TextInputElement | null) => {
      if (!el || !shouldTransliterate(el)) {
        setLiveTranslit(null);
        return;
      }
      const cursor = el.selectionStart ?? el.value.length;
      const hit = getActiveLatinWordAtCursor(el.value, cursor);
      if (!hit) {
        setLiveTranslit(null);
        return;
      }
      const candidates = getTamilTransliterationCandidates(hit.word);
      if (candidates.length === 0) {
        setLiveTranslit(null);
        return;
      }
      setLiveTranslit({
        word: hit.word,
        candidates,
        start: hit.start,
        end: hit.end,
      });
    },
    [shouldTransliterate]
  );

  const commitReplacementOnElement = useCallback(
    (el: TextInputElement, start: number, end: number, replacement: string, suffix = '') => {
      const insertChunk = `${replacement}${suffix}`;
      const nextValue = el.value.slice(0, start) + insertChunk + el.value.slice(end);
      const nextCursor = start + insertChunk.length;
      setNativeInputValue(el, nextValue);
      setLiveTranslit(null);
      requestAnimationFrame(() => {
        if (document.contains(el)) {
          try {
            el.setSelectionRange(nextCursor, nextCursor);
          } catch {
            // ignore
          }
        }
      });
    },
    []
  );

  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      if (isEditableTextElement(e.target)) {
        activeElementRef.current = e.target;
        const label =
          e.target.getAttribute('aria-label') ||
          e.target.getAttribute('placeholder') ||
          e.target.name ||
          '';
        setActiveFieldLabel(label);
        setIsActiveFieldTranslit(shouldTransliterate(e.target));
        updateLiveStateForElement(e.target);
      }
    };

    const handleInput = (e: Event) => {
      const target = e.target;
      if (!isEditableTextElement(target)) return;
      activeElementRef.current = target;
      setIsActiveFieldTranslit(shouldTransliterate(target));
      updateLiveStateForElement(target);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (!isEditableTextElement(target) || !shouldTransliterate(target)) return;

      const boundaryKeys = [' ', ',', '.', ';', '!', '?'];
      const live = liveTranslitRef.current;

      if (live && live.candidates.length > 0 && boundaryKeys.includes(e.key)) {
        e.preventDefault();
        const suffix = e.key === ' ' ? ' ' : `${e.key} `;
        commitReplacementOnElement(target, live.start, live.end, live.candidates[0], suffix);
        return;
      }

      if (live && live.candidates.length > 0 && e.key === 'Tab') {
        commitReplacementOnElement(target, live.start, live.end, live.candidates[0], '');
        return;
      }

      if (live && live.candidates.length > 0 && e.key === 'Enter' && target.type !== 'search') {
        if (target instanceof HTMLTextAreaElement) {
          e.preventDefault();
          commitReplacementOnElement(target, live.start, live.end, live.candidates[0], '\n');
        } else {
          // Convert pending English word into Tamil before form submit proceeds
          commitReplacementOnElement(target, live.start, live.end, live.candidates[0], '');
        }
      }
    };

    const handleFocusOut = (e: FocusEvent) => {
      const target = e.target;
      if (!isEditableTextElement(target) || !shouldTransliterate(target)) return;
      // Only auto-commit on real blur away from input (skip if clicking a suggestion bar button)
      const nextTarget = e.relatedTarget as HTMLElement | null;
      if (nextTarget && nextTarget.dataset?.translitControl === 'true') {
        return;
      }
      const cursor = target.selectionStart ?? target.value.length;
      const hit = getActiveLatinWordAtCursor(target.value, cursor);
      if (hit) {
        const candidates = getTamilTransliterationCandidates(hit.word);
        if (candidates.length > 0) {
          const nextValue =
            target.value.slice(0, hit.start) + candidates[0] + target.value.slice(hit.end);
          setNativeInputValue(target, nextValue);
          setLiveTranslit(null);
        }
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('input', handleInput);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('input', handleInput);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, [commitReplacementOnElement, shouldTransliterate, updateLiveStateForElement]);

  const getActiveTarget = useCallback((): TextInputElement | null => {
    const current = activeElementRef.current;
    if (current && document.contains(current)) return current;
    const firstInput = document.querySelector<HTMLInputElement>(
      'input[type="text"], input[type="search"], textarea'
    );
    return firstInput || null;
  }, []);

  const openKeyboard = useCallback(
    (target?: TextInputElement | null) => {
      if (target) {
        activeElementRef.current = target;
        target.focus();
        setIsActiveFieldTranslit(shouldTransliterate(target));
        updateLiveStateForElement(target);
      }
      setIsOpen(true);
    },
    [shouldTransliterate, updateLiveStateForElement]
  );

  const closeKeyboard = useCallback(() => setIsOpen(false), []);
  const toggleKeyboard = useCallback(() => setIsOpen((prev) => !prev), []);

  const insertAtElementCursor = useCallback(
    (el: TextInputElement, text: string, replaceWhole = false) => {
      activeElementRef.current = el;
      if (replaceWhole) {
        setNativeInputValue(el, text);
        requestAnimationFrame(() => {
          el.focus();
          try {
            el.setSelectionRange(text.length, text.length);
          } catch {
            // ignore
          }
        });
        return;
      }

      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const prevChar = start > 0 ? el.value[start - 1] : '';
      const needsSpace =
        prevChar && prevChar !== ' ' && !text.startsWith(' ') && text.length > 1;
      const payload = needsSpace ? ` ${text}` : text;
      const nextValue = el.value.slice(0, start) + payload + el.value.slice(end);
      const nextCursor = start + payload.length;

      setNativeInputValue(el, nextValue);
      requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(nextCursor, nextCursor);
        } catch {
          // ignore
        }
      });
    },
    []
  );

  const insertText = useCallback(
    (text: string) => {
      const el = getActiveTarget();
      if (!el) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const nextValue = el.value.slice(0, start) + text + el.value.slice(end);
      const nextCursor = start + text.length;

      setNativeInputValue(el, nextValue);
      requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(nextCursor, nextCursor);
        } catch {
          // Ignore selection errors on unsupported input types
        }
      });
    },
    [getActiveTarget]
  );

  const backspace = useCallback(() => {
    const el = getActiveTarget();
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;

    if (start !== end) {
      const nextValue = el.value.slice(0, start) + el.value.slice(end);
      setNativeInputValue(el, nextValue);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start, start);
      });
      return;
    }

    if (start <= 0) return;

    const before = el.value.slice(0, start);
    let removeLen = 1;
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const segmenter = new Intl.Segmenter('ta', { granularity: 'grapheme' });
      const segments = Array.from(segmenter.segment(before));
      if (segments.length > 0) {
        removeLen = segments[segments.length - 1].segment.length;
      }
    }
    const nextCursor = Math.max(0, start - removeLen);
    const nextValue = el.value.slice(0, nextCursor) + el.value.slice(end);

    setNativeInputValue(el, nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  }, [getActiveTarget]);

  const clearInput = useCallback(() => {
    const el = getActiveTarget();
    if (!el) return;
    setNativeInputValue(el, '');
    setLiveTranslit(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(0, 0);
    });
  }, [getActiveTarget]);

  const applyTranslitCandidate = useCallback(
    (replacement: string, appendSpace = true) => {
      const el = getActiveTarget();
      const live = liveTranslitRef.current;
      if (!el || !live) return;
      commitReplacementOnElement(
        el,
        live.start,
        live.end,
        replacement,
        appendSpace ? ' ' : ''
      );
      requestAnimationFrame(() => {
        el.focus();
      });
    },
    [commitReplacementOnElement, getActiveTarget]
  );

  const convertActiveFieldToTamil = useCallback(() => {
    const el = getActiveTarget();
    if (!el || !el.value) return;
    const converted = transliteratePhraseToTamil(el.value);
    setNativeInputValue(el, converted);
    setLiveTranslit(null);
    requestAnimationFrame(() => {
      el.focus();
    });
  }, [getActiveTarget]);

  return (
    <TamilKeyboardContext.Provider
      value={{
        isOpen,
        openKeyboard,
        closeKeyboard,
        toggleKeyboard,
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
        insertAtElementCursor,
      }}
    >
      {children}
    </TamilKeyboardContext.Provider>
  );
}

export function useTamilKeyboard(): TamilKeyboardContextValue {
  const ctx = useContext(TamilKeyboardContext);
  if (!ctx) throw new Error('useTamilKeyboard must be used within TamilKeyboardProvider');
  return ctx;
}
