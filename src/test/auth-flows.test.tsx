import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from '../App';

const originalPath = window.location.pathname;

function setPath(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

describe('Toast notifications', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/login');
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', originalPath);
  });

  it('shows and dismisses a visible toast for show-toast actions', async () => {
    render(<App />);
    // A failed login routes through App-level showToast (previously a no-op
    // console.log) — it renders in the toast stack AND the inline banner.
    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'trader@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));

    await waitFor(() => {
      expect(screen.getAllByText('Invalid email or password.').length).toBeGreaterThan(1);
    });
    const toastMessage = screen.getAllByText('Invalid email or password.').find(el => el.closest('.axi-toast'));
    expect(toastMessage).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    await waitFor(() => {
      expect(document.querySelector('.axi-toast')).toBeNull();
    });
    // The inline error banner is independent of the toast and stays visible.
    expect(screen.getAllByText('Invalid email or password.').length).toBeGreaterThan(0);
  });
});

describe('Command palette', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', originalPath);
  });

  it('opens with Ctrl+K, filters, and closes with Escape', async () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = await screen.findByPlaceholderText('Search assets, tools, or pages...');
    expect(input).toBeTruthy();

    fireEvent.change(input, { target: { value: 'blog' } });
    expect(screen.getByRole('button', { name: 'Market News & Blog' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('Search assets, tools, or pages...')).toBeNull();
    });
  });

  it('ArrowDown moves the highlight and Enter runs the highlighted action', async () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = await screen.findByPlaceholderText('Search assets, tools, or pages...');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const highlighted = document.querySelector('[aria-current="true"]');
    expect(highlighted?.textContent || '').toContain('Voice Note');

    fireEvent.change(input, { target: { value: 'settings' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('Search assets, tools, or pages...')).toBeNull();
    });
    expect(window.location.pathname).toBe('/settings');
  });
});

describe('Email action links', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', originalPath);
  });

  it('routes /reset-password to the standalone reset screen and back', async () => {
    window.history.replaceState({}, '', '/reset-password?mode=resetPassword&oobCode=TESTCODE');
    render(<App />);

    // Heading renders while the (stubbed) code verification runs.
    await screen.findByText('Password recovery');

    setPath('/signup');
    // Back in the app chrome: the account application wizard for /signup
    // (Axi-style welcome screen, step 0 of the onboarding flow).
    await screen.findByText('Welcome to Axi!');
    expect(screen.queryByText('Password recovery')).toBeNull();
  });

  it('routes /verify-email to the standalone verification screen', async () => {
    window.history.replaceState({}, '', '/verify-email?mode=verifyEmail&oobCode=TESTCODE');
    render(<App />);
    await screen.findByText('Verify your email');
  });
});

describe('Social sign-in', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/login');
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', originalPath);
  });

  it('starts the server-side Google OAuth redirect without Firebase popups', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Log In with Google' }));
    expect(open).toHaveBeenCalledWith('/api/auth/google/start', '_self');
    expect(screen.queryByText(/temporarily unavailable/)).toBeNull();
    open.mockRestore();
  });
});
