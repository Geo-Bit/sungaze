import React, { useEffect, useState } from "react";
import type { CastMember, EnrichedFilm, FilmReview } from "../types/film.ts";
import { MediaPlayer, type ActiveVideoMode } from "./MediaPlayer.tsx";

interface ScreeningStageProps {
  film: EnrichedFilm;
  review?: FilmReview;
  activeVideo: ActiveVideoMode;
  onSelectVideo: (mode: ActiveVideoMode) => void;
}

const STATUS_LABELS: Record<FilmReview["status"], string> = {
  must_see: "★ Must See",
  interested: "✓ Interested",
  pass: "✕ Passed",
  roulette: "🎲 Blind Roulette Pick",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const CastPortraitChip: React.FC<{ member: CastMember }> = ({ member }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [member.imageUrl]);

  const showImg = Boolean(member.imageUrl) && !imgFailed;

  return (
    <div className="cast-chip">
      {showImg ? (
        <img
          className="cast-avatar"
          src={member.imageUrl}
          alt={member.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="cast-avatar cast-avatar-fallback" aria-hidden="true">
          {getInitials(member.name)}
        </div>
      )}
      <div className="cast-name">{member.name}</div>
      {member.knownFor && <div className="cast-known">{member.knownFor}</div>}
    </div>
  );
};

export const ScreeningStage: React.FC<ScreeningStageProps> = ({
  film,
  review,
  activeVideo,
  onSelectVideo,
}) => {
  const [expandedSynopsis, setExpandedSynopsis] = useState(false);
  const [expandedShowtimes, setExpandedShowtimes] = useState(false);
  const [revealedBlind, setRevealedBlind] = useState(false);

  useEffect(() => {
    setExpandedSynopsis(false);
    setExpandedShowtimes(false);
    setRevealedBlind(false);
  }, [film.id]);

  // Keep locked Blind Roulette films spoiler-free on stage unless explicitly revealed
  if (review?.status === "roulette" && !revealedBlind) {
    return (
      <section className="roulette-veil-card" aria-label="Blind Roulette pick">
        <span className="pill pill-status-roulette">🎲 Blind Roulette Pick</span>
        <h1 className="film-title">{film.name}</h1>
        <div className="film-submeta">
          <span>{film.sections.join(" · ")}</span>
          {film.runtime > 0 && <span>· {film.runtime} min</span>}
          {film.country && <span>· {film.country}</span>}
          {film.language && <span>· {film.language}</span>}
        </div>
        <div className="roulette-veil-note">
          🙈 Synopsis, still image, director credits, cast, and trailer are hidden so
          you can walk into this screening completely blind.
        </div>
        {review.note && (
          <div className="prev-works">
            Note: <em>{review.note}</em>
          </div>
        )}
        <button
          type="button"
          className="nav-btn"
          onClick={() => setRevealedBlind(true)}
        >
          Peek at Details (Spoils Blind Pick)
        </button>
      </section>
    );
  }

  const hasLongerSynopsis =
    film.fullDescription.length > film.shortDescription.length + 10;
  const displayedSynopsis = expandedSynopsis
    ? film.fullDescription
    : film.shortDescription;

  const metaParts: string[] = [];
  if (film.runtime > 0) metaParts.push(`${film.runtime} min`);
  if (film.country) metaParts.push(film.country);
  if (film.language) metaParts.push(film.language);
  if (film.year) metaParts.push(film.year);

  const scoreTooltip = `Priority ${film.priorityScore}/100 — Section ${film.priorityBreakdown.section}, Pedigree ${film.priorityBreakdown.pedigree}, Buzz ${film.priorityBreakdown.buzz}, Media ${film.priorityBreakdown.readiness}`;

  const castMembers = film.castMembers ?? [];
  const hasRichCast = castMembers.some(
    (c) => Boolean(c.imageUrl) || Boolean(c.knownFor),
  );
  const keyCrew = film.keyCrew ?? [];
  const allSlots = film.screeningSlots ?? [];
  // Prioritize Matinee Pass slots first so the group spots eligible times at a glance
  const orderedSlots = [
    ...allSlots.filter((s) => s.isMatineePass),
    ...allSlots.filter((s) => !s.isMatineePass),
  ];
  const visibleSlots = expandedShowtimes
    ? orderedSlots
    : orderedSlots.slice(0, 3);
  const hiddenSlotCount = orderedSlots.length - visibleSlots.length;
  const hasCreditsBlock =
    film.directors.length > 0 ||
    film.cast.length > 0 ||
    keyCrew.length > 0 ||
    orderedSlots.length > 0;

  return (
    <article className="screening-stage" key={film.id}>
      <MediaPlayer
        film={film}
        activeVideo={activeVideo}
        onSelectVideo={onSelectVideo}
      />

      <div className="dossier">
        <div className="badge-row">
          <span className="pill pill-rank" title={scoreTooltip}>
            #{film.priorityRank}
          </span>
          {film.sections.map((section) => (
            <span key={section} className="pill pill-section">
              {section}
            </span>
          ))}
          {film.genres.slice(0, 3).map((genre) => (
            <span key={genre} className="pill pill-meta">
              {genre}
            </span>
          ))}
          {film.hasMatinee && (
            <span
              className="pill pill-online"
              title={
                film.screenings?.length
                  ? `Matinee Pass eligible (Jan 25–29, before 5 PM MT):\n${film.screenings.join("\n")}`
                  : "Matinee Pass eligible (Jan 25–29, before 5 PM MT)"
              }
            >
              Matinee
            </span>
          )}
          {film.availableOnline && (
            <span className="pill pill-online">Online</span>
          )}
          {review && (
            <span className={`pill pill-status-${review.status}`}>
              {STATUS_LABELS[review.status]}
            </span>
          )}
        </div>

        <h1 className="film-title">{film.name}</h1>

        {metaParts.length > 0 && (
          <div className="film-submeta">{metaParts.join(" · ")}</div>
        )}

        {review?.note && (
          <div className="dossier-note-preview" aria-label="Saved film note">
            <span className="dossier-note-icon" aria-hidden="true">✎</span>
            <span>{review.note}</span>
          </div>
        )}

        <div>
          <p className="film-synopsis">{displayedSynopsis}</p>
          {hasLongerSynopsis && (
            <button
              type="button"
              className="synopsis-toggle"
              onClick={() => setExpandedSynopsis((v) => !v)}
            >
              {expandedSynopsis ? "Show shorter snippet" : "Read full synopsis"}
            </button>
          )}
        </div>

        {hasCreditsBlock && (
          <div className="credits-card">
            {film.directors.length > 0 && (
              <div className="credit-row">
                <div>
                  <span className="credit-label">
                    {film.creatorRole === "Director"
                      ? "Directed by"
                      : film.creatorRole === "Creator"
                        ? "Created by"
                        : "Lead Artist"}
                  </span>
                  {film.directors.map((d) => d.name).join(", ")}
                </div>
                {film.directors.some((d) => d.previousWorks.length > 0) && (
                  <div className="prev-works">
                    Previously:{" "}
                    {film.directors
                      .flatMap((d) => d.previousWorks)
                      .slice(0, 4)
                      .map((w, idx) => (
                        <React.Fragment key={`${w.title}-${idx}`}>
                          {idx > 0 ? ", " : ""}
                          <em>{w.title}</em>
                          {w.year ? ` (${w.year})` : ""}
                        </React.Fragment>
                      ))}
                  </div>
                )}
              </div>
            )}

            {hasRichCast ? (
              <div>
                <div className="cast-section-label">Starring</div>
                <div className="cast-strip">
                  {castMembers.slice(0, 5).map((member) => (
                    <CastPortraitChip key={member.name} member={member} />
                  ))}
                </div>
              </div>
            ) : (
              film.cast.length > 0 && (
                <div className="credit-row">
                  <span className="credit-label">Starring</span>
                  {film.cast.slice(0, 6).join(", ")}
                </div>
              )
            )}

            {keyCrew.length > 0 && (
              <div className="crew-divider">
                <div className="cast-section-label" style={{ marginBottom: 2 }}>
                  Behind the Camera
                </div>
                <div className="crew-chips">
                  {keyCrew.map((item) => (
                    <span
                      key={item.role}
                      className={`crew-chip${item.highlight ? " crew-highlight" : ""}`}
                    >
                      <span className="crew-role">{item.role}</span>{" "}
                      {item.names.join(", ")}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {orderedSlots.length > 0 && (
              <div className="crew-divider">
                <div className="cast-section-label" style={{ marginBottom: 2 }}>
                  Boulder Showtimes
                </div>
                <div className="showtime-chips">
                  {visibleSlots.map((slot, idx) => (
                    <span
                      key={`${slot.date}-${slot.timeLabel}-${slot.venue ?? idx}`}
                      className={`showtime-chip${slot.isMatineePass ? " matinee" : ""}`}
                      title={
                        slot.isMatineePass
                          ? "Eligible for Sundance 2027 Matinee Pass (Jan 25–29, before 5 PM MT)"
                          : "Public in-person Boulder screening"
                      }
                    >
                      {slot.isMatineePass && (
                        <span className="showtime-sun" aria-label="Matinee Pass">
                          ☀
                        </span>
                      )}
                      <strong>
                        {slot.dayLabel} · {slot.timeLabel}
                      </strong>
                      {slot.venue && (
                        <span className="showtime-venue">{slot.venue}</span>
                      )}
                    </span>
                  ))}
                  {hiddenSlotCount > 0 && (
                    <button
                      type="button"
                      className="showtime-more-btn"
                      onClick={() => setExpandedShowtimes(true)}
                    >
                      +{hiddenSlotCount} more
                    </button>
                  )}
                  {expandedShowtimes && orderedSlots.length > 3 && (
                    <button
                      type="button"
                      className="showtime-more-btn"
                      onClick={() => setExpandedShowtimes(false)}
                    >
                      Show fewer
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="dossier-footer">
          <span>
            {film.interests.length > 0
              ? film.interests.slice(0, 3).join(" · ")
              : film.formats.join(" · ")}
          </span>
          {film.url && (
            <a
              className="sundance-link"
              href={film.url}
              target="_blank"
              rel="noreferrer"
            >
              Official Sundance Page ↗
            </a>
          )}
        </div>
      </div>
    </article>
  );
};
