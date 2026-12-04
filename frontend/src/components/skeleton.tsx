/**
 * Loading placeholders shaped like the real pages, so nothing jumps when data arrives.
 * Flat grey blocks with a slow pulse; still for anyone who turned off motion in their OS.
 */

const WRAP = "mx-auto w-full max-w-[1200px] px-6";

/** One grey block. `onTint` for blocks sitting on a tinted band. */
export function Bone({ className = "", onTint = false }: { className?: string; onTint?: boolean }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-[8px] motion-reduce:animate-none ${onTint ? "bg-tint-sky" : "bg-track"} ${className}`}
    />
  );
}

/** Same footprint as TimelineChart before it measures itself. */
function ChartBone() {
  return <Bone className="h-[512px] w-full min-[706px]:h-[634px]" />;
}

/** Screen readers hear one short status instead of a pile of empty blocks. */
function Status({ label }: { label: string }) {
  return (
    <p role="status" className="sr-only">
      {label}
    </p>
  );
}

export function HomeSkeleton() {
  return (
    <>
      <Status label="Loading the latest prices" />
      <section className="bg-tint-blue">
        <div className={`${WRAP} space-y-4 pt-12 pb-14 sm:pt-20 sm:pb-20`}>
          <Bone onTint className="h-11 w-[85%] sm:h-16 sm:w-[70%]" />
          <Bone onTint className="h-11 w-[55%] sm:hidden" />
          <div className="space-y-3 pt-4">
            <Bone onTint className="h-5 w-[90%] max-w-2xl" />
            <Bone onTint className="h-5 w-[65%] max-w-xl" />
          </div>
        </div>
      </section>
      <section className={`${WRAP} pt-12 sm:pt-16`}>
        <div className="mb-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="w-full max-w-3xl space-y-3">
            <Bone className="h-4 w-56" />
            <Bone className="h-6 w-full" />
            <Bone className="h-6 w-[70%]" />
          </div>
          <Bone className="h-11 w-44 shrink-0" />
        </div>
        <ChartBone />
      </section>
    </>
  );
}

export function SuburbSkeleton() {
  return (
    <div className={`${WRAP} space-y-14`}>
      <Status label="Loading the suburb" />
      <div className="space-y-6">
        <Bone className="h-6 w-72" />
        <div className="space-y-4">
          <Bone className="h-14 w-56 sm:h-16" />
          <Bone className="h-6 w-full max-w-3xl" />
          <Bone className="h-6 w-[60%] max-w-2xl" />
          <Bone className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-3">
          <Bone className="h-9 w-40" />
          <Bone className="h-9 w-56" />
        </div>
      </div>
      <div className="border-t border-line pt-6">
        <Bone className="mb-4 h-4 w-96 max-w-full" />
        <ChartBone />
      </div>
      <div className="grid gap-12 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-4 border-t-2 border-line pt-5">
            <Bone className="h-7 w-64" />
            {[0, 1, 2, 3, 4].map((r) => (
              <Bone key={r} className="h-10 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
