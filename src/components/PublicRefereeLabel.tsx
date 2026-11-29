type Props = {
  match: { refereeAssigned?: boolean; refereePublicName?: string | null };
  className?: string;
};

export function PublicRefereeLabel({ match, className }: Props) {
  if (match.refereeAssigned !== true) return null;

  return (
    <span className={className}>Scheidsrechter: {match.refereePublicName?.trim() || "anoniem"}</span>
  );
}
