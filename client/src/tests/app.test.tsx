import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { TamilVirtualKeyboard } from '../components/common/TamilVirtualKeyboard';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { LanguageProvider, useLanguage } from '../context/LanguageContext';
import { TamilKeyboardProvider, useTamilKeyboard } from '../context/TamilKeyboardContext';
import { ProfileSettingsPage } from '../pages/ProfileSettingsPage';
import { transliteratePhraseToTamil } from '../utils/tamilTransliterate';

const mockSwitchRole = vi.fn();
const mockUpdateProfile = vi.fn();

vi.mock('../context/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('../context/AuthContext')>(
    '../context/AuthContext'
  );
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: 'default-admin',
        name: 'Shop Administrator',
        email: 'admin@shop.local',
        phone: '',
        role: 'admin' as const,
        permissions: [],
        preferredLanguage: 'ta' as const,
      },
      activeRole: 'admin' as const,
      shopSettings: null,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      switchRole: mockSwitchRole,
      updateProfile: mockUpdateProfile,
      refreshSession: vi.fn(),
      hasPermission: () => true,
      setShopSettings: vi.fn(),
    }),
  };
});

function KeyboardHarness() {
  const [val, setVal] = React.useState('');
  const { openKeyboard } = useTamilKeyboard();
  return (
    <div>
      <input
        aria-label="Tamil Search"
        type="text"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onFocus={(e) => openKeyboard(e.currentTarget)}
      />
      <TamilVirtualKeyboard />
    </div>
  );
}

function LanguageHarness() {
  const { lang, setLang, t } = useLanguage();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="title">{t('appTitle')}</span>
      <button type="button" onClick={() => setLang('en')}>
        Switch EN
      </button>
    </div>
  );
}

describe('Frontend Component & Tamil UI Tests', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('defaults to Tamil interface language and toggles to English cleanly', () => {
    localStorage.clear();
    render(
      <LanguageProvider>
        <LanguageHarness />
      </LanguageProvider>
    );
    expect(screen.getByTestId('lang').textContent).toBe('ta');
    expect(screen.getByTestId('title').textContent).toBe('டிஜிட்டல் விலை பட்டியல்');

    fireEvent.click(screen.getByText('Switch EN'));
    expect(screen.getByTestId('lang').textContent).toBe('en');
    expect(screen.getByTestId('title').textContent).toBe('Digital Price Catalogue');
  });

  it('inserts Tamil letters, vowel combinations, and handles backspace via Tamil Virtual Keyboard', () => {
    render(
      <LanguageProvider>
        <TamilKeyboardProvider>
          <KeyboardHarness />
        </TamilKeyboardProvider>
      </LanguageProvider>
    );

    const input = screen.getByLabelText('Tamil Search') as HTMLInputElement;
    fireEvent.focus(input);

    expect(screen.getByTestId('tamil-virtual-keyboard')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'க' }));
    fireEvent.click(screen.getByRole('button', { name: 'கா' }));
    expect(input.value).toBe('கா');

    fireEvent.click(screen.getByRole('button', { name: 'Backspace' }));
    expect(input.value).toBe('');
  });

  it('navigates directly to dashboard from /login without showing a login screen', () => {
    localStorage.clear();
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LanguageProvider>
          <TamilKeyboardProvider>
            <AppRoutes />
          </TamilKeyboardProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /முகப்பு|Dashboard/i })).toBeInTheDocument();
    expect(screen.getAllByText(/REK Shop/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /உள்நுழைக|Sign In/i })).not.toBeInTheDocument();
  });

  it('transliterates typed English/Tanglish words into Tamil on Space and via phrase converter', () => {
    expect(transliteratePhraseToTamil('copper wire')).toBe('காப்பர் வயர்');
    expect(transliteratePhraseToTamil('vanakkam')).toBe('வணக்கம்');

    function TranslitHarness() {
      const [val, setVal] = React.useState('');
      return (
        <TamilKeyboardProvider>
          <input
            aria-label="Tamil Name Input"
            data-tamil-input="true"
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
          <TamilVirtualKeyboard />
        </TamilKeyboardProvider>
      );
    }

    render(
      <LanguageProvider>
        <TranslitHarness />
      </LanguageProvider>
    );

    const input = screen.getByLabelText('Tamil Name Input') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.input(input, { target: { value: 'copper' } });
    input.setSelectionRange(6, 6);
    fireEvent.input(input);

    expect(screen.getByTestId('tamil-translit-bar')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: ' ' });
    expect(input.value).toBe('காப்பர் ');
  });

  it('supports Tamil (ta-IN) and English (en-IN) microphone switching and speech capture', () => {
    const instances: Array<{
      lang: string;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      abort: ReturnType<typeof vi.fn>;
      onstart: (() => void) | null;
      onresult: ((ev: unknown) => void) | null;
      onend: (() => void) | null;
    }> = [];

    class MockSpeechRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        this.onstart?.();
      });
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = MockSpeechRecognition;
    const captured: Array<{ text: string; lang: string }> = [];

    render(
      <TamilKeyboardProvider>
        <VoiceInputButton
          defaultVoiceLang="ta-IN"
          onResult={(text, langUsed) => captured.push({ text, lang: langUsed })}
        />
      </TamilKeyboardProvider>
    );

    // Trigger Tamil mic
    fireEvent.click(screen.getByRole('button', { name: /Voice input \(Tamil\)/i }));
    expect(instances[0].lang).toBe('ta-IN');
    act(() => {
      instances[0].onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: 'காப்பர் வயர்', confidence: 0.95 } },
        },
      });
      instances[0].onend?.();
    });
    expect(captured[0]).toEqual({ text: 'காப்பர் வயர்', lang: 'ta-IN' });

    // Toggle language to English (EN) and trigger English mic
    fireEvent.click(screen.getByRole('button', { name: 'த' }));
    fireEvent.click(screen.getByRole('button', { name: /Voice input \(English\)/i }));
    expect(instances[1].lang).toBe('en-IN');
    act(() => {
      instances[1].onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: 'PVC Pipe', confidence: 0.95 } },
        },
      });
      instances[1].onend?.();
    });
    expect(captured[1]).toEqual({ text: 'PVC Pipe', lang: 'en-IN' });
  });

  it('renders separated Admin and Staff profile tabs in Profile Settings without inline Role Switch', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <ProfileSettingsPage />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /சுயவிவர அமைப்புகள்|Profile Settings/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Admin சுயவிவரம்|Admin Profile/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Staff சுயவிவரம்|Staff Profile/i })).toBeInTheDocument();
  });

  it('renders ErrorBoundary fallback UI instead of white screen on unexpected render error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function CrashComponent(): React.ReactNode {
      throw new Error('Boom render failure');
    }
    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>
    );
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Boom render failure')).toBeInTheDocument();
    spy.mockRestore();
  });
});
