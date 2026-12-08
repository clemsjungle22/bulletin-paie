/** Affiché à la place du contenu tant que DATABASE_URL n'est pas renseigné. */
export function BaseNonConfiguree({ consequence }: { consequence: string }) {
  return (
    <div className="carte border-l-4 border-amber">
      <p className="font-medium text-ink">Base de données non configurée</p>
      <p className="mt-1 text-sm text-ink-soft">
        Copier <code className="rounded bg-cream px-1">.env.example</code> en{" "}
        <code className="rounded bg-cream px-1">.env.local</code>, renseigner <code>DATABASE_URL</code> (projet
        Supabase), appliquer les migrations (<code>npm run db:migrate</code>), puis redémarrer le serveur.{" "}
        {consequence}
      </p>
    </div>
  );
}
