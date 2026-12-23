import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AcademyVideoPlayer from '../components/AcademyVideoPlayer';
import AcademyView from '../components/AcademyView';

describe('AcademyVideoPlayer', () => {
  it('loads the course playlist into a privacy-enhanced embed on play', () => {
    const { container } = render(
      <div className="aspect-video">
        <AcademyVideoPlayer title="Basics of CFD Trading" playlistId="PLtest123" poster="https://example.com/poster.jpg" />
      </div>,
    );
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Play Basics of CFD Trading/ }));
    const iframe = container.querySelector('iframe');
    expect(iframe?.getAttribute('src')).toContain('youtube-nocookie.com/embed/videoseries?list=PLtest123');
    expect(iframe?.getAttribute('allow')).toContain('autoplay');
    expect(iframe?.getAttribute('title')).toBe('Basics of CFD Trading');
  });

  it('plays direct course video files with native controls', () => {
    const { container } = render(<AcademyVideoPlayer title="Lesson One" videoUrl="https://cdn.example.com/lesson.mp4" />);
    fireEvent.click(screen.getByRole('button', { name: /Play Lesson One/ }));
    const video = container.querySelector('video');
    expect(video?.getAttribute('src')).toBe('https://cdn.example.com/lesson.mp4');
    expect(video?.controls).toBe(true);
  });

  it('links to the official interactive course when no embeddable video is configured', () => {
    render(
      <AcademyVideoPlayer
        title="Risk Management Strategies"
        courseUrl="https://www.axi.com/int/learn-to-trade/axi-academy/risk-management"
      />,
    );
    const link = screen.getByRole('link', { name: /Open interactive course/ });
    expect(link.getAttribute('href')).toContain('axi.com/int/learn-to-trade/axi-academy/risk-management');
    expect(link.getAttribute('target')).toBe('_blank');
  });
});

describe('AcademyView course modal', () => {
  it('opens a working video player for the CFD course instead of a placeholder', async () => {
    const { container } = render(<AcademyView setView={vi.fn()} showToast={vi.fn()} navigate={vi.fn()} />);
    fireEvent.click(screen.getByAltText('Basics of CFD Trading'));
    expect(await screen.findByRole('dialog', { name: /Basics of CFD Trading/ })).toBeTruthy();
    expect(screen.queryByText(/would play here/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Play Basics of CFD Trading/ }));
    await waitFor(() => {
      expect(container.querySelector('iframe')?.getAttribute('src') ?? '').toContain('PLnSelbHUB6GQuVB5eX0aZSR-mpHRzgyI3');
    });
  });
});
