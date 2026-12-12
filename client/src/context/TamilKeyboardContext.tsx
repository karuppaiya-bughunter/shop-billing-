import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

type TextInputElement = HTMLInputElement | HTMLTextAreaElement;

interface TamilKeyboardContextValue {
  isOpen: boolean;
  openKeyboard: (target?: TextInputElement | null) => void;
  closeKeyboard: () => void;
  toggleKeyboard: () => void;
  insertText: (text: string) => void;
  backspace: () => void;
  clearInput: () => void;
  activeFieldLabel: string;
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

function setNativeInputValue(el: TextInputElement, nextValue: string): void {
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
  const activeElementRef = useRef<TextInputElement | null>(null);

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
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, []);

  const getTarget = (): TextInputElement | null => {
    const current = activeElementRef.current;
    if (current && document.contains(current)) return current;
    const firstInput = document.querySelector<HTMLInputElement>(
      'input[type="text"], input[type="search"], textarea'
    );
    return firstInput || null;
  };

  const openKeyboard = useCallback((target?: TextInputElement | null) => {
    if (target) {
      activeElementRef.current = target;
      target.focus();
    }
    setIsOpen(true);
  }, []);

  const closeKeyboard = useCallback(() => setIsOpen(false), []);
  const toggleKeyboard = useCallback(() => setIsOpen((prev) => !prev), []);

  const insertText = useCallback((text: string) => {
    const el = getTarget();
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
  }, []);

  const backspace = useCallback(() => {
    const el = getTarget();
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
    // Remove full Tamil combining character sequence if present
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
  }, []);

  const clearInput = useCallback(() => {
    const el = getTarget();
    if (!el) return;
    setNativeInputValue(el, '');
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(0, 0);
    });
  }, []);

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
