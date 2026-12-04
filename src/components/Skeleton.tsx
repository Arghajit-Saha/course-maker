export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={"animate-pulse bg-[var(--track)] rounded-md " + className} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden grid grid-cols-1 lg:grid-cols-[1.2fr_1fr]">
        <SkeletonBlock className="aspect-video w-full rounded-none" />
        <div className="p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <SkeletonBlock className="h-3 w-28" />
            <SkeletonBlock className="h-7 w-4/5" />
            <SkeletonBlock className="h-4 w-1/2" />
          </div>
          <div className="space-y-3">
            <SkeletonBlock className="h-1.5 w-full" />
            <SkeletonBlock className="h-10 w-40" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-6">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4"
          >
            <SkeletonBlock className="aspect-video w-full" />
            <SkeletonBlock className="h-3 w-1/3" />
            <SkeletonBlock className="h-5 w-4/5" />
            <SkeletonBlock className="h-1.5 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="h-screen flex flex-col bg-[var(--page-bg)] overflow-hidden">
      <div className="h-14 border-b border-[var(--border)] bg-[var(--surface)] px-6 flex items-center justify-between">
        <SkeletonBlock className="h-4 w-64" />
        <SkeletonBlock className="h-7 w-28" />
      </div>
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px] overflow-hidden">
        <div className="p-5 lg:p-7 space-y-6 overflow-y-auto">
          <SkeletonBlock className="aspect-video w-full rounded-lg" />
          <div className="space-y-3">
            <SkeletonBlock className="h-3 w-32" />
            <SkeletonBlock className="h-7 w-2/3" />
          </div>
        </div>
        <div className="hidden lg:block border-l border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
          <SkeletonBlock className="h-4 w-32" />
          <SkeletonBlock className="h-1.5 w-full" />
          <SkeletonBlock className="h-8 w-full" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonBlock key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotesSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
        >
          <SkeletonBlock className="h-4 w-14" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}
