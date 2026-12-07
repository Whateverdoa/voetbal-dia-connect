export const wedstrijdzakenPilotPath = "/test/wedstrijdzaken";

export const isWedstrijdzakenPilot =
  process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "codex/dia-live-knvb-pilot";
