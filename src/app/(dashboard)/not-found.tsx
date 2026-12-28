import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/feedback";
import { ButtonLink } from "@/components/ui/Button";
import { routes } from "@/lib/routes";

export default function PageNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="We could not find this page"
      description="It may have been removed, or the link is wrong."
      action={<ButtonLink href={routes.today}>Go to Today</ButtonLink>}
    />
  );
}
