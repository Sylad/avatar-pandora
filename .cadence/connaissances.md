# Connaissances du projet

- le halo du codex actualise ses coordonnées par requestAnimationFrame. Déplacer le pointeur après freeze() laisse le halo à son ancienne position jusqu’à thaw(). (L90, 2026-12-30)
- depuis L92, `title-sweep.mjs` s’importe sans build, mais `fichePages()` exige toujours `frontend/dist`. (L92, 2026-12-30)
