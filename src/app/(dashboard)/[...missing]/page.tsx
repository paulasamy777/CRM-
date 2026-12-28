import { notFound } from "next/navigation";

/** An unknown address still shows the navigation, so nobody is stuck. */
export default function MissingPage() {
  notFound();
}
