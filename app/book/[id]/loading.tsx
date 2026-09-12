export default function BookLoading() {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-100" aria-busy="true" aria-label="Loading book details">
      <div className="relative min-h-dvh w-full max-w-[430px] animate-pulse bg-cream-50 pb-10 sm:border-x sm:border-line">
        <div className="px-5 pt-6">
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 rounded-full bg-cream-200" />
            <div className="h-10 w-10 rounded-full bg-cream-200" />
          </div>
          <div className="mt-6 flex flex-col items-center">
            <div className="h-[216px] w-[152px] rounded-[12px] bg-cream-200" />
            <div className="mt-4 h-7 w-48 rounded-full bg-cream-200" />
            <div className="mt-2 h-4 w-32 rounded-full bg-cream-200" />
            <div className="mt-3 h-8 w-36 rounded-full bg-cream-200" />
            <div className="mt-5 grid w-full grid-cols-3 gap-2">
              <div className="h-[68px] rounded-2xl bg-cream-200" />
              <div className="h-[68px] rounded-2xl bg-cream-200" />
              <div className="h-[68px] rounded-2xl bg-cream-200" />
            </div>
            <div className="mt-3 h-32 w-full rounded-2xl bg-cream-200" />
          </div>
        </div>
      </div>
    </div>
  );
}
