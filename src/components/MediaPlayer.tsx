import React, { useEffect, useState } from "react";
import type { EnrichedFilm } from "../types/film.ts";

export type ActiveVideoMode = "none" | "trailer" | "vibe" | "artist";

interface MediaPlayerProps {
  film: EnrichedFilm;
  activeVideo: ActiveVideoMode;
  onSelectVideo: (mode: ActiveVideoMode) => void;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  film,
  activeVideo,
  onSelectVideo,
}) => {
  const [stillIndex, setStillIndex] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStillIndex(0);
    setBrokenUrls({});
  }, [film.id]);

  const stills =
    film.stillImages && film.stillImages.length > 0
      ? film.stillImages
      : film.stillImage
        ? [film.stillImage]
        : [];
  const safeStillIndex = stills.length > 0 ? stillIndex % stills.length : 0;
  const activeStillUrl = stills[safeStillIndex] ?? "";
  const hasValidStill = Boolean(activeStillUrl) && !brokenUrls[activeStillUrl];

  const showVibePill = !film.trailer && Boolean(film.directorVibeTrailer);
  const showArtistPill = Boolean(film.meetTheArtist);
  const showGallerySwitcher = stills.length > 1 && activeVideo === "none";
  const hasAnyStripItem =
    Boolean(film.trailer) || showVibePill || showArtistPill || showGallerySwitcher;

  const activeMedia =
    activeVideo === "trailer" && film.trailer
      ? {
          kind: "trailer" as const,
          embedUrl: film.trailer.embedUrl,
          url: film.trailer.url,
          provider: film.trailer.provider,
          bannerText: `OFFICIAL TRAILER · ${film.name}`,
          title: `${film.name} trailer`,
        }
      : activeVideo === "vibe" && film.directorVibeTrailer
        ? {
            kind: "vibe" as const,
            embedUrl: film.directorVibeTrailer.trailer.embedUrl,
            url: film.directorVibeTrailer.trailer.url,
            provider: film.directorVibeTrailer.trailer.provider,
            bannerText: `DIRECTOR’S PREVIOUS WORK · “${film.directorVibeTrailer.workTitle}”${
              film.directorVibeTrailer.workYear
                ? ` (${film.directorVibeTrailer.workYear})`
                : ""
            } — Vibe Check (Not ${film.name})`,
            title: `${film.directorVibeTrailer.workTitle} trailer`,
          }
        : activeVideo === "artist" && film.meetTheArtist
          ? {
              kind: "artist" as const,
              embedUrl: film.meetTheArtist.embedUrl,
              url: film.meetTheArtist.url,
              provider: "youtube" as const,
              bannerText: "SUNDANCE INSTITUTE · Meet the Artist 2027",
              title: film.meetTheArtist.title,
            }
          : null;

  const stepStill = (delta: number) => {
    if (stills.length <= 1) return;
    setStillIndex((idx) => (idx + delta + stills.length) % stills.length);
  };

  return (
    <div className="media-card">
      <div className="media-frame">
        {activeMedia ? (
          <div className="embed-wrap">
            <div className={`embed-context-banner ${activeMedia.kind}`}>
              <span>{activeMedia.bannerText}</span>
              <div className="embed-banner-actions">
                <a
                  href={activeMedia.url}
                  target="_blank"
                  rel="noreferrer"
                  className="embed-ext-link"
                >
                  Open ↗
                </a>
                <button
                  type="button"
                  className="embed-close"
                  onClick={() => onSelectVideo("none")}
                >
                  ← Back to Still
                </button>
              </div>
            </div>
            {activeMedia.provider === "direct" ? (
              <video
                className="media-video"
                src={activeMedia.embedUrl}
                controls
                autoPlay
              />
            ) : (
              <iframe
                className="embed-iframe"
                src={activeMedia.embedUrl}
                title={activeMedia.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </div>
        ) : hasValidStill ? (
          <img
            className="media-still"
            src={activeStillUrl}
            alt={`Film still from ${film.name}`}
            onError={() =>
              setBrokenUrls((prev) => ({ ...prev, [activeStillUrl]: true }))
            }
          />
        ) : (
          <div className="media-poster-fallback">
            <div className="fallback-section">
              {film.sections[0] ?? "Sundance 2027"}
            </div>
            <div className="fallback-title">{film.name}</div>
          </div>
        )}
      </div>

      {hasAnyStripItem && (
        <div className="media-strip">
          <div className="media-action-pills">
            {film.trailer && (
              <button
                type="button"
                className={`play-trailer-btn${activeVideo === "trailer" ? " active" : ""}`}
                onClick={() =>
                  onSelectVideo(activeVideo === "trailer" ? "none" : "trailer")
                }
              >
                ▶ {activeVideo === "trailer" ? "Playing Trailer" : "Watch Trailer"}{" "}
                <span className="kbd-hint">Space</span>
              </button>
            )}

            {showVibePill && film.directorVibeTrailer && (
              <button
                type="button"
                className={`vibe-btn${activeVideo === "vibe" ? " active" : ""}`}
                onClick={() =>
                  onSelectVideo(activeVideo === "vibe" ? "none" : "vibe")
                }
                title={`Watch trailer for ${film.directorVibeTrailer.directorName}'s previous film`}
              >
                <span>▶</span>
                <span className="vibe-tag">Director’s Vibe</span>
                <span>
                  “{film.directorVibeTrailer.workTitle}”
                  {film.directorVibeTrailer.workYear
                    ? ` (${film.directorVibeTrailer.workYear})`
                    : ""}
                </span>
              </button>
            )}

            {showArtistPill && film.meetTheArtist && (
              <button
                type="button"
                className={`artist-btn${activeVideo === "artist" ? " active" : ""}`}
                onClick={() =>
                  onSelectVideo(activeVideo === "artist" ? "none" : "artist")
                }
                title={film.meetTheArtist.title}
              >
                <span>🎬</span>
                <span>Meet the Artist</span>
                {film.meetTheArtist.duration && (
                  <span className="artist-dur">{film.meetTheArtist.duration}</span>
                )}
              </button>
            )}
          </div>

          {showGallerySwitcher && (
            <div className="still-switcher" aria-label="Film stills">
              <button
                type="button"
                className="still-nav"
                onClick={() => stepStill(-1)}
                aria-label="Previous still"
              >
                ‹
              </button>
              <div className="still-dots">
                {stills.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    className={`still-dot${idx === safeStillIndex ? " active" : ""}`}
                    onClick={() => setStillIndex(idx)}
                    aria-label={`Still ${idx + 1} of ${stills.length}`}
                  />
                ))}
              </div>
              <span className="still-count">
                {safeStillIndex + 1}/{stills.length}
              </span>
              <button
                type="button"
                className="still-nav"
                onClick={() => stepStill(1)}
                aria-label="Next still"
              >
                ›
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
