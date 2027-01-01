import BottomNav from "@/components/BottomNav";

export default function BookLoading() {
  return (
    <div
      className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64"
      aria-busy="true"
      aria-label="Loading book details"
    >
      <div className="relative mx-auto min-h-dvh w-full max-w-4xl animate-pulse px-5 pb-16 pt-6 sm:px-8 md:pt-10">
        <div className="flex items-center justify-between">
          <div className="h-10 w-10 rounded-full bg-cream-200" />
          <div className="h-10 w-10 rounded-full bg-cream-200" />
        </div>
        <div className="mt-6 md:mt-8 md:grid md:grid-cols-12 md:items-start md:gap-8">
          <div className="flex flex-col items-center md:col-span-4">
            <div className="h-[216px] w-[152px] rounded-[12px] bg-cream-200" />
            <div className="mt-5 hidden h-12 w-full rounded-2xl bg-cream-200 md:block" />
          </div>
          <div className="mt-4 flex flex-col items-center md:col-span-8 md:mt-0 md:items-start">
            <div className="h-7 w-56 rounded-full bg-cream-200" />
            <div className="mt-2 h-4 w-36 rounded-full bg-cream-200" />
            <div className="mt-3 h-9 w-48 rounded-full bg-cream-200" />
            <div className="mt-5 grid w-full grid-cols-3 gap-2.5">
              <div className="h-[68px] rounded-2xl bg-cream-200" />
              <div className="h-[68px] rounded-2xl bg-cream-200" />
              <div className="h-[68px] rounded-2xl bg-cream-200" />
            </div>
            <div className="mt-4 h-36 w-full rounded-2xl bg-cream-200" />
          </div>
        </div>
      </div>

      <BottomNav active="library" desktopOnly />
    </div>
  );
}
