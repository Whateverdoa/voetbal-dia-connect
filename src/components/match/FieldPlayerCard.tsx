/**
 * FieldPlayerCard — EA FC-style card for the field view.
 * Supports photo or silhouette, phone/tablet/presentation sizes.
 */
import { getRoleColor, getRoleLabel } from "@/lib/roleColors";
import { useCardSize, type CardSizeMode } from "@/hooks/useCardSize";
import { firstNameOf, type CardNameMode } from "@/lib/cards/formatCardName";
import type { DisciplineBadge } from "@/lib/cards/cardRules";
import { DisciplineCardMark } from "./DisciplineCardMark";

interface FieldPlayerCardProps {
  playerId?: string;
  interactive?: boolean;
  name: string;
  number: number | null | undefined;
  position: string;
  x: number;
  y: number;
  isSelected: boolean;
  isDimmed: boolean;
  isEmpty: boolean;
  onClick: () => void;
  photoUrl?: string | null;
  sizeMode?: CardSizeMode;
  nameDisplay?: CardNameMode;
  /** Season total minutes (coach card toggle). */
  seasonMinutes?: number;
  /** Yellow/red discipline mark on the shield. */
  disciplineBadge?: DisciplineBadge;
  /** Appended after the centering translate/scale (e.g. counter-rotation). */
  extraTransform?: string;
}

function PlayerIcon({ size = 20, color = "#fff" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} opacity={0.9}>
      <circle cx="12" cy="7" r="4" />
      <path d="M12 13c-4.42 0-8 1.79-8 4v2h16v-2c0-2.21-3.58-4-8-4z" />
    </svg>
  );
}

export function FieldPlayerCard({
  playerId,
  interactive = false,
  name,
  number,
  position,
  x,
  y,
  isSelected,
  isDimmed,
  isEmpty,
  onClick,
  photoUrl,
  sizeMode = "auto",
  nameDisplay = "first",
  seasonMinutes,
  disciplineBadge,
  extraTransform,
}: FieldPlayerCardProps) {
  const sz = useCardSize(sizeMode);
  const rc = getRoleColor(position);
  const posLabel = getRoleLabel(position);
  const isCompact = sizeMode === "compact";
  const cardWidth = isCompact ? `clamp(42px, 12cqw, ${sz.card}px)` : sz.card;
  const avatarSize = isCompact ? `clamp(12px, 4cqw, ${sz.avatar}px)` : sz.avatar;
  const edgeInset = `calc(${cardWidth} / 2 + 1px)`;
  const left = isCompact
    ? `clamp(${edgeInset}, ${x}%, calc(100% - ${edgeInset}))`
    : `${x}%`;
  const scale = isSelected ? 1.08 : 1;
  const emptyTransform = extraTransform
    ? `translate(-50%, -50%) ${extraTransform}`
    : "translate(-50%, -50%)";
  const cardTransform = extraTransform
    ? `translate(-50%, -50%) scale(${scale}) ${extraTransform}`
    : `translate(-50%, -50%) scale(${scale})`;
  const preserve3d = extraTransform
    ? ({ transformStyle: "preserve-3d" } as const)
    : undefined;

  if (isEmpty) {
    return (
      <div
        onClick={onClick}
        className="absolute flex items-center justify-center cursor-pointer rounded-xl border"
        style={{
          left,
          top: `${y}%`,
          width: cardWidth,
          height: cardWidth,
          transform: emptyTransform,
          ...preserve3d,
          background: "rgba(255,255,255,0.06)",
          borderColor: "rgba(255,255,255,0.12)",
          transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
          opacity: isDimmed ? 0.3 : 0.6,
          zIndex: 5,
        }}
      >
        <span className="text-white/30 text-lg font-light">+</span>
      </div>
    );
  }

  const fieldLabel =
    nameDisplay === "full" ? name.trim() : firstNameOf(name);
  const displayNumber = number != null ? String(number) : "?";
  const isPresentation = sizeMode === "presentation";
  const showNaturalCase = isCompact || nameDisplay === "full";

  return (
    <div
      data-testid={playerId ? `field-player-${playerId}` : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? `${fieldLabel}, nummer ${displayNumber}` : undefined}
      aria-pressed={interactive ? isSelected : undefined}
      onKeyDown={interactive ? (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      } : undefined}
      onClick={onClick}
      className="absolute flex flex-col items-center cursor-pointer"
      style={{
        left,
        top: `${y}%`,
        transform: cardTransform,
        ...preserve3d,
        zIndex: isSelected ? 100 : Math.round(y),
        transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
        opacity: isDimmed ? 0.4 : 1,
        filter: isDimmed ? "grayscale(0.5)" : "none",
      }}
    >
      <div
        className={`relative flex flex-col items-center overflow-hidden ${isCompact ? "rounded-md" : "rounded-xl"}`}
        style={{
          width: cardWidth,
          background: isSelected
            ? "linear-gradient(135deg, rgba(250,204,21,0.3), rgba(250,204,21,0.1))"
            : "linear-gradient(135deg, rgba(30,41,59,0.9), rgba(15,23,42,0.95))",
          border: isSelected
            ? "2px solid rgba(250,204,21,0.8)"
            : "1px solid rgba(255,255,255,0.1)",
          boxShadow: isCompact
            ? "0 2px 5px rgba(0,0,0,0.3)"
            : isSelected
              ? "0 0 24px rgba(250,204,21,0.4), 0 8px 32px rgba(0,0,0,0.5)"
              : "0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.05)",
          backdropFilter: isCompact ? undefined : "blur(16px)",
        }}
      >
        <div className={isCompact ? "absolute top-0.5 left-0.5" : "absolute top-1 left-1"} style={{ lineHeight: 1 }}>
          <span
            className="font-bold uppercase"
            style={{ color: rc.bg, fontSize: sz.posFont, letterSpacing: "0.05em" }}
          >
            {posLabel}
          </span>
        </div>

        <div className={`absolute flex items-start gap-0.5 ${isCompact ? "top-0.5 right-0.5 leading-none" : "top-1 right-1"}`}>
          {disciplineBadge ? (
            <DisciplineCardMark badge={disciplineBadge} size="md" />
          ) : null}
          <span className="font-mono font-bold text-white" style={{ fontSize: sz.numFont }}>
            {displayNumber}
          </span>
        </div>

        <div className={`relative mb-0.5 ${isCompact ? "mt-2.5" : "mt-3"}`}>
          <div
            className="relative rounded-full flex items-center justify-center overflow-hidden"
            style={{
              width: avatarSize,
              height: avatarSize,
              background: `linear-gradient(135deg, ${rc.bg}40, ${rc.bg}15)`,
              border: isPresentation
                ? "2px solid #FFE713"
                : `1.5px solid ${rc.bg}50`,
              boxShadow: isPresentation ? "0 0 10px rgba(255,231,19,0.35)" : undefined,
            }}
          >
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : (
              <PlayerIcon size={sz.icon} color={rc.bg} />
            )}
          </div>
          {isPresentation ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/logos/dia.png"
              alt=""
              className="pointer-events-none absolute -bottom-1 -right-1 rounded-full bg-dia-black/80 p-0.5"
              style={{ width: sz.avatar * 0.38, height: sz.avatar * 0.38, objectFit: "contain" }}
            />
          ) : null}
        </div>

        <div className={`w-full text-center ${isCompact ? "p-px" : "px-0.5 py-1"}`} style={{ background: rc.bg }}>
          <span
            className={`block font-bold leading-tight ${isCompact ? "wrap-anywhere" : ""}`}
            title={isCompact ? fieldLabel : undefined}
            style={{
              color: rc.text,
              fontSize: nameDisplay === "full" ? Math.max(9, sz.nameFont - 2) : sz.nameFont,
              letterSpacing: showNaturalCase ? "0.02em" : "0.08em",
              textTransform: showNaturalCase ? "none" : "uppercase",
            }}
          >
            {fieldLabel}
          </span>
          {seasonMinutes !== undefined ? (
            <span
              className="block tabular-nums opacity-90"
              style={{
                color: rc.text,
                fontSize: Math.max(8, sz.nameFont - 1),
              }}
            >
              {seasonMinutes}&prime;
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
