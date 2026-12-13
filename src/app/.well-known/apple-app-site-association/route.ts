export const dynamic = "force-static";

const matchCode = "$(alnum)".repeat(6);

export function GET() {
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: ["9KPT86259R.nl.inheif.dialive.coach"],
          components: [
            { "/": `/live/${matchCode}` },
            { "/": `/live/${matchCode}/` },
          ],
        },
      ],
    },
  });
}
