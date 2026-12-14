import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CountrySelect from '../components/CountrySelect';

afterEach(() => cleanup());

describe('CountrySelect', () => {
  it('opens above clipped page containers, filters countries, and returns the selected value', async () => {
    const onChange = vi.fn();
    render(<div style={{ overflow: 'hidden', height: 160 }}><CountrySelect value="" onChange={onChange} /></div>);

    fireEvent.click(screen.getByRole('button', { name: 'Country of residence' }));
    const listbox = await screen.findByRole('listbox', { name: 'Choose your country of residence' });
    expect(listbox).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search countries' }), { target: { value: 'New Zealand' } });
    fireEvent.click(await screen.findByRole('option', { name: 'New Zealand' }));

    expect(onChange).toHaveBeenCalledWith('New Zealand');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });

  it('does not select a country until the user chooses one', async () => {
    const onChange = vi.fn();
    render(<CountrySelect value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Country of residence' }));
    await screen.findByRole('listbox', { name: 'Choose your country of residence' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
