import { publicTerms } from "@/server/public-trips";
import { publicRoute } from "@/server/route";

export const GET = publicRoute<{ slug: string; kind: string }>(({ params }) => publicTerms(params.slug, params.kind));
