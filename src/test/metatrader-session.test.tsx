import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import MetaTraderTerminalPanel, { resolveWebTerminalUrl } from '../components/MetaTraderTerminalPanel';

describe('resolveWebTerminalUrl', () => {
  it('accepts only HTTPS terminal URLs', () => {
    expect(resolveWebTerminalUrl('https://broker.example/terminal')).toBe('https://broker.example/terminal');
    expect(resolveWebTerminalUrl('http://broker.example/terminal')).toBeNull();
    expect(resolveWebTerminalUrl('javascript:alert(1)')).toBeNull();
    expect(resolveWebTerminalUrl('not a url')).toBeNull();
    expect(resolveWebTerminalUrl('')).toBeNull();
    expect(resolveWebTerminalUrl(undefined)).toBeNull();
    expect(resolveWebTerminalUrl(null)).toBeNull();
  });
});

describe('MetaTraderTerminalPanel (in-site MT session)', () => {
  it('fails closed: opening the session without a configured terminal embeds nothing', () => {
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} />);
    expect(screen.getByRole('button', { name: /Open MT5 session/i })).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));

    expect(screen.getByText(/Browser terminal setup is pending/i)).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('opens the broker terminal inside the page when configured, with a new-tab escape hatch', () => {
    const { container } = render(
      <MetaTraderTerminalPanel platform="MT4" terminalUrl="https://broker.example/mt4-terminal" />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open MT4 session/i }));

    const iframe = container.querySelector('iframe');
    expect(iframe).toBeTruthy();
    expect(iframe?.getAttribute('title')).toMatch(/MT4 WebTerminal/);
    expect(iframe?.getAttribute('src')).toBe('https://broker.example/mt4-terminal');
    expect(iframe?.getAttribute('sandbox')).toContain('allow-scripts');

    const newTab = screen.getByRole('link', { name: /Open in new tab/i });
    expect(newTab.getAttribute('href')).toBe('https://broker.example/mt4-terminal');
    expect(newTab.getAttribute('target')).toBe('_blank');
  });

  it('closing the session removes the embedded terminal view', () => {
    const { container } = render(
      <MetaTraderTerminalPanel platform="MT5" terminalUrl="https://broker.example/mt5-terminal" />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));
    expect(container.querySelector('iframe')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Close session/i }));
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('button', { name: /Open MT5 session/i })).toBeTruthy();
  });
});
