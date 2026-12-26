import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import SettingsView from '../components/SettingsView';
import AccountsView from '../components/AccountsView';

/**
 * Axi onboarding wizard + client portal parity (reference screenshots):
 * the wizard is rebuilt in the Axi design language (cream page, red
 * word-mark, step dots, yellow primary action, outline option cards,
 * documents-before-agreeing), the signed-in hub greets the client like
 * the Axi portal, Settings gains Statements / MCP Management / Passkeys
 * tabs, and Tools gains the Autochartist resource card. Honesty rules:
 * statements download the user's real transaction history, passkeys are
 * labelled unavailable until they exist, and no Axi marketing terms
 * (Premium pricing, leverage above the 1:500 account cap) are copied.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ transactions: [], paymentMethods: [] }),
  }));
});

describe('Axi onboarding wizard parity', () => {
  it('primary wizard action is the Axi yellow with dark text', () => {
    const css = read('src/index.css');
    expect(css).toMatch(/\.auth-primary \{[^}]*background: #FFCC00/);
    expect(css).toMatch(/\.auth-primary \{[^}]*color: #16161A/);
  });

  it('wizard shell is the cream Axi layout with red logo and step dots', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('max-w-[560px]');
    expect(src).toContain('<AxiLogo variant="red" size="lg" />');
    expect(src).toContain('WIZARD_STEPS.map');
    expect(src).not.toContain('ACCOUNT APPLICATION');
  });

  it('option cards use the Axi red-outline selection; MT4 matches MT5 red', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('bg-white border-[#E3000F] ring-2 ring-[#E3000F]/25');
    expect(src).not.toContain('border-blue-600');
    expect(src).not.toContain('text-blue-600');
    expect(src).not.toContain('liqudity');
    expect(src).toContain('You can open one account per platform.');
  });

  it('tier specs stay honest (no copied Axi Premium terms)', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('Variable — see live spreads');
    expect(src).toContain('Per broker terms');
    expect(src).not.toContain('$4.50');
  });

  it('documents are listed for review before agreeing, opening the real legal pages', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('Review and agree');
    expect(src).toContain("{ label: 'Client Agreement', hash: '#client-agreement' }");
    expect(src).toContain("{ label: 'Product Schedule', hash: '#product-schedule' }");
    expect(src).toContain("{ label: 'Axi Select Terms', hash: '#axi-select-terms' }");
    expect(src).toContain("{ label: 'Cryptoasset Product Information', hash: '#cryptoasset-information' }");
    expect(src).toContain('window.location.hash = doc.hash');
    expect(src).toContain("setView && setView('legal')");
    expect(src).toContain('I agree to the Terms &amp; Conditions, Client Agreement, Product Schedule, Axi Select Terms, Cryptoasset Product Information and Privacy Policy.');
  });

  it('currency/leverage step carries the Axi helper lines', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('Higher leverage increases both profit potential and loss risk');
    expect(src).toContain('if you join Axi Select, your MT5 account currency will default to USD');
    expect(src).not.toContain('1:1000');
  });

  it('signed-in hub greets the client like the Axi portal', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).toContain('Welcome{hubFirstName');
    expect(src).toContain('Axi Client Portal');
    expect(src).toContain('Learn to trade');
    expect(src).toContain('Session ready');
    expect(src).toContain('USD {balance.toFixed(2)}');
  });

  it('welcome step still renders the greeting', () => {
    render(
      <AccountsView
        showToast={vi.fn()}
        openSignUp={vi.fn()}
        signUpStep={0}
        setSignUpStep={vi.fn()}
        setView={vi.fn()}
        user={null}
      />,
    );
    expect(screen.getByText('Welcome to Axi!')).toBeTruthy();
  });
});

describe('Settings tabs: Statements, MCP Management, Passkeys', () => {
  const signedInUser = { uid: 'test-user', email: 'trader@example.com', displayName: 'Test Trader' };
  const renderSettings = () => render(
    <SettingsView user={signedInUser} showToast={vi.fn()} setView={vi.fn()} />,
  );

  it('Statements tab downloads a real statement built from GET /api/transactions', async () => {
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: /statements/i }));
    expect(await screen.findByText('Download Account Statements')).toBeTruthy();
    expect(screen.getByRole('button', { name: /download statement/i })).toBeTruthy();
    expect(await screen.findByText(/in this period/)).toBeTruthy();
    const src = read('src/components/SettingsView.tsx');
    expect(src).toContain("authenticatedFetch('/api/transactions'");
  });

  it('Passkeys tab is honest that passkeys are not offered yet', async () => {
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: /^passkeys/i }));
    expect(await screen.findByText(/Create a passkey for AxiTrades/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /create a passkey/i })).toBeTruthy();
  });

  it('MCP Management tab shows the copyable server URL, Claude connect card and FAQ', async () => {
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: /mcp management/i }));
    expect(await screen.findByDisplayValue('https://www.axitrades.com/api/mcp')).toBeTruthy();
    expect(screen.getByRole('button', { name: /copy mcp server url/i })).toBeTruthy();
    const connect = await screen.findByRole('link', { name: /^connect$/i });
    expect(connect.getAttribute('href')).toContain('claude.ai/settings/connectors');
    expect(await screen.findByText(/What is the AxiTrades MCP connection\?/)).toBeTruthy();
  });
});

describe('Tools: Autochartist resource card', () => {
  it('has a card and an on-page section with real navigation', () => {
    const src = read('src/components/ToolsView.tsx');
    expect(src).toContain("title: 'Autochartist'");
    expect(src).toContain('id="tool-autochartist"');
    expect(src).toContain('lg:grid-cols-5');
    expect(src).toContain("setView?.('trading')");
  });
});
