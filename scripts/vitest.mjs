// Lance vitest avec un chemin de projet dont la lettre de lecteur est en majuscule.
//
// Sous Windows, si le dossier courant s'écrit « c:\… » (cas des terminaux VS
// Code), vitest se charge depuis « file:///c:/… » alors que les fichiers de test
// l'importent depuis « file:///C:/… ». Node garde alors deux copies de vitest et
// chaque fichier de test plante sur son premier describe : « Cannot read
// properties of undefined (reading 'config') ». Sans effet hors Windows.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = fileURLToPath(new URL("..", import.meta.url)).replace(/^[a-z]:/, (l) => l.toUpperCase());
const vitest = join(racine, "node_modules", "vitest", "vitest.mjs");

const r = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], { cwd: racine, stdio: "inherit" });
process.exit(r.status ?? 1);
