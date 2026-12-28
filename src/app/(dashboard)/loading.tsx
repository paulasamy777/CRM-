import { Loading, Skeleton, SkeletonRows } from "@/components/feedback";

/** Shows at once when someone moves to a page, while the server checks their access. */
export default function PageLoading() {
  return (
    <div className="px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
      <Loading className="mb-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </Loading>
      <SkeletonRows rows={6} />
    </div>
  );
}
