import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TamilVirtualKeyboard } from '../components/common/TamilVirtualKeyboard';
import { LanguageProvider, useLanguage } from '../context/LanguageContext';
import { TamilKeyboardProvider, useTamilKeyboard } from '../context/TamilKeyboardContext';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../context/AuthContext', async () => {
  const actual = await vi.importActual<typeof import('../context/AuthContext')>(
    '../context/AuthContext'
  );
  return {
    ...actual,
    useAuth: () => ({
      user: null,
      shopSettings: null,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
      hasPermission: () => false,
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

  it('renders internal staff Login page without customer registration or e-commerce links', () => {
    localStorage.clear();
    render(
      <MemoryRouter>
        <LanguageProvider>
          <LoginPage />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /உள்நுழைக|Sign In/i })).toBeInTheDocument();
    expect(screen.queryByText(/register|sign up|cart|checkout/i)).not.toBeInTheDocument();
  });
});
