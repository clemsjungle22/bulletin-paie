"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Les écrans pas encore construits restent visibles mais inactifs (pas de lien vers une 404). */
const ENTREES = [
  { href: "/import", libelle: "Import", disponible: true },
  { href: "/bulletins", libelle: "Bulletins", disponible: false },
  { href: "/employes", libelle: "Employés", disponible: false },
  { href: "/clients", libelle: "Clients", disponible: true },
  { href: "/parametres", libelle: "Paramètres", disponible: true },
] as const;

/**
 * Lit l'URL pour marquer l'onglet actif. Sur une route dynamique (/clients/[id]),
 * l'URL n'est connue qu'à la requête : le layout l'entoure donc d'un <Suspense>
 * dont le repli est `ListeNavigation` sans onglet actif.
 */
export function Navigation() {
  return <ListeNavigation chemin={usePathname()} />;
}

export function ListeNavigation({ chemin }: { chemin: string | null }) {
  return (
    <nav aria-label="Navigation principale" className="flex items-center gap-1 overflow-x-auto">
      {ENTREES.map((e) => {
        const actif = chemin !== null && (chemin === e.href || chemin.startsWith(`${e.href}/`));
        if (!e.disponible) {
          return (
            <span
              key={e.href}
              title="Bientôt disponible"
              aria-disabled="true"
              className="cursor-default rounded-full px-3.5 py-1.5 text-sm text-ink-faint/60"
            >
              {e.libelle}
            </span>
          );
        }
        return (
          <Link
            key={e.href}
            href={e.href}
            aria-current={actif ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm transition ${
              actif ? "bg-ink text-white" : "text-ink-soft hover:bg-black/5"
            }`}
          >
            {e.libelle}
          </Link>
        );
      })}
    </nav>
  );
}
