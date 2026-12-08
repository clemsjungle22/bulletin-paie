/** En-tête de page : eyebrow, grand titre, sous-titre, action éventuelle à droite. */
export function EnTete({
  eyebrow,
  titre,
  children,
  action,
}: {
  eyebrow: string;
  titre: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
      <div>
        <p className="petites-capitales flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-navy" aria-hidden />
          {eyebrow}
        </p>
        <h1 className="mt-3 font-display text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.045em] text-ink sm:text-[3.6rem]">
          {titre}
        </h1>
        {children && <p className="mt-3 max-w-2xl text-ink-soft">{children}</p>}
      </div>
      {action}
    </div>
  );
}
