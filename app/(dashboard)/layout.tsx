import { Suspense } from "react";
import { ListeNavigation, Navigation } from "./navigation";

export default function LayoutTableauDeBord({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col px-4 pb-16 sm:px-6">
      <header className="sticky top-4 z-20 mt-4">
        <div className="flex items-center justify-between gap-4 rounded-full border border-white/60 bg-white/70 py-2 pr-2 pl-5 shadow-[0_8px_30px_rgba(26,26,26,0.06)] backdrop-blur-2xl">
          <span className="font-display text-sm font-semibold tracking-tight text-ink">Bulletins de paie</span>
          <Suspense fallback={<ListeNavigation chemin={null} />}>
            <Navigation />
          </Suspense>
        </div>
      </header>
      <main className="mt-10 flex-1">{children}</main>
    </div>
  );
}
