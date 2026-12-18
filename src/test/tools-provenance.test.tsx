import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ToolsView from '../components/ToolsView';

afterEach(() => vi.unstubAllGlobals());

describe('tools market-data provenance', () => {
  it('renders events returned by the live endpoint, not the old baseline calendar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        live: true,
        events: [{
          id: 'live-release', date: '2026-12-18', time: '12:30', currency: 'USD',
          title: 'Live provider release', description: 'Provider supplied description', impact: 'HIGH', forecast: '1.2', previous: '1.1',
        }],
      }),
    }));
    render(<ToolsView />);

    expect(await screen.findByText('Live provider release')).toBeTruthy();
    expect(screen.queryByText('Non-Farm Employment Change (NFP)')).toBeNull();
    expect(screen.getByText(/Live provider data for global macroeconomic releases/)).toBeTruthy();
  });

  it('shows an unavailable state instead of sample events when the provider is offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ live: false, events: [] }),
    }));
    render(<ToolsView />);

    expect((await screen.findAllByText('The economic calendar is temporarily unavailable. Please try again later.')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Non-Farm Employment Change (NFP)')).toBeNull();
    expect(screen.queryByText('Unemployment Rate')).toBeNull();
  });
});
