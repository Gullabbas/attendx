import { GlassCard, Skeleton } from "@/components/ui/primitives";

export default function EmployeeLoading() {
  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
      <GlassCard className="space-y-5 lg:col-span-5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-3 w-48" />
        </div>
        <div className="flex justify-center py-6">
          <Skeleton className="h-40 w-40 rounded-full" />
        </div>
        <Skeleton className="h-16 w-full" />
      </GlassCard>
      <GlassCard className="space-y-4 lg:col-span-7">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-64 w-full sm:h-72" />
      </GlassCard>
    </div>
  );
}
