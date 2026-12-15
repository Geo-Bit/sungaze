import React, { useEffect, useState } from "react";
import type { EnrichedFilm } from "../types/film.ts";

interface MediaPlayerProps {
  film: EnrichedFilm;
  showTrailer: boolean;
  onToggleTrailer: () => void;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  film,
  showTrailer,
  onToggleTrailer,
}) => {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [film.id]);

  const hasValidStill = Boolean(film.stillImage) && !imageError;

  return (
    <div className="media-card">
      <div className="media-frame">
        {showTrailer && film.trailer ? (
          film.trailer.provider === "direct" ? (
            <video
              className="media-video"
              src={film.trailer.embedUrl}
              controls
              autoPlay
            />
          ) : (
            <iframe
              className="media-iframe"
              src={film.trailer.embedUrl}
              title={`${film.name} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          )
        ) : (
          <>
            {hasValidStill ? (
              <img
                className="media-still"
                src={film.stillImage}
                alt={`Film still from ${film.name}`}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="media-poster-fallback">
                <div className="fallback-section">
                  {film.sections[0] ?? "Sundance 2027"}
                </div>
                <div className="fallback-title">{film.name}</div>
              </div>
            )}
            {film.trailer && (
              <>
                <div className="media-scrim" />
                <div className="media-overlay-bar">
                  <button
                    type="button"
                    className="play-trailer-btn"
                    onClick={onToggleTrailer}
                  >
                    ▶ Watch Trailer <span className="kbd-hint">Space</span>
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {showTrailer && film.trailer && (
        <div className="media-subbar">
          <button
            type="button"
            className="synopsis-toggle"
            onClick={onToggleTrailer}
          >
            ← Back to Still
          </button>
          <a href={film.trailer.url} target="_blank" rel="noreferrer">
            Open trailer directly ↗
          </a>
        </div>
      )}
    </div>
  );
};
