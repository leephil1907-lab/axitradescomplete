import { useState } from 'react';
import { ExternalLink, PlayCircle } from 'lucide-react';

interface AcademyVideoPlayerProps {
  title: string;
  poster?: string;
  /** YouTube video id (single video embed). */
  youtubeId?: string;
  /** YouTube playlist id (course series embed, e.g. Axi's CFD Trading Course). */
  playlistId?: string;
  /** Direct mp4/WebM course video URL (native player). */
  videoUrl?: string;
  /** Official interactive course page, used when no embeddable video exists yet. */
  courseUrl?: string;
}

/**
 * Academy course player. Shows a lightweight poster facade first (no
 * third-party requests until the learner presses play), then swaps in the
 * real player: a privacy-enhanced YouTube embed for video/playlist ids, or
 * native controls for direct mp4 files. Courses without an embeddable video
 * link to the official interactive course instead of faking a player.
 */
export default function AcademyVideoPlayer({ title, poster, youtubeId, playlistId, videoUrl, courseUrl }: AcademyVideoPlayerProps) {
  const [started, setStarted] = useState(false);
  const embedSrc = playlistId
    ? `https://www.youtube-nocookie.com/embed/videoseries?list=${playlistId}&autoplay=1&rel=0`
    : youtubeId
      ? `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`
      : null;
  const hasEmbed = Boolean(embedSrc || videoUrl);

  if (started && embedSrc) {
    return (
      <iframe
        title={title}
        src={embedSrc}
        className="h-full w-full"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }

  if (started && videoUrl) {
    return <video className="h-full w-full bg-black" src={videoUrl} poster={poster} controls autoPlay playsInline preload="metadata" />;
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {poster && <img src={poster} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-slate-950/60" aria-hidden="true" />
      <div className="relative flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
        {hasEmbed ? (
          <button type="button" onClick={() => setStarted(true)} aria-label={`Play ${title}`} className="group flex flex-col items-center outline-none">
            <PlayCircle className="h-16 w-16 text-[#E3000F] transition-transform group-hover:scale-110" aria-hidden="true" />
            <span className="mt-2 text-sm font-bold">Watch course video</span>
          </button>
        ) : courseUrl ? (
          <>
            <PlayCircle className="h-16 w-16 text-[#E3000F]" aria-hidden="true" />
            <p className="max-w-md text-sm leading-6 text-slate-200">
              This course runs as an interactive lesson series with embedded video, written chapters and quizzes.
            </p>
            <a
              href={courseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
            >
              Open interactive course <ExternalLink size={15} aria-hidden="true" />
            </a>
          </>
        ) : (
          <p className="text-sm text-slate-300">Video lessons for this course are being added.</p>
        )}
      </div>
    </div>
  );
}
