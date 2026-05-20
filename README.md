# BCD Time Ring

Horloge punk/techno mono-fichier. Au centre, le jour de la semaine en français
(toggle FR/EN). Autour, un anneau d'arcs qui encode la date+heure complète en BCD :
chaque bit dessine un arc sur la piste extérieure (1) ou intérieure (0).

Six couches de mouvement interchangeables : **Orrery**, **Oscilloscope**, **Ripple**,
**Particles**, **Spiral**, **Radar**. Hub central avec menu visuel.

## Live

https://asceticpy.github.io/time-ring/

## Stack

- HTML + CSS + JS vanilla, SVG (variante Particles en Canvas).
- Aucune dépendance runtime. Pipeline de build Node pour publication (terser +
  javascript-obfuscator + clean-css + html-minifier-terser).
- Le source à la racine reste lisible ; `dist/` contient la version obfusquée
  publiée sur GitHub Pages.

## Développement

```bash
# Ouvrir le source en local
open index.html

# Build de publication
npm install
npm run build
# → dist/ prêt à déployer
```

GitHub Pages déploie automatiquement à chaque push sur `main` via le workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Mode "fond d'écran"

Chaque variante accepte des flags via query string pour un usage en wallpaper
([Plash](https://github.com/sindresorhus/Plash) sur macOS) :

| Flag | Effet |
|------|-------|
| `?bare=1` | Masque le toggle FR/EN et la mini-nav inter-variantes |
| `?nodate=1` | Masque la date sous le jour |
| `?noday=1` | Masque le jour central (anneau seul) |
| `?noscan=1` | Désactive les scanlines |
| `?noglitch=1` | Désactive l'aberration chromatique |

Exemple wallpaper minimal :

```
https://asceticpy.github.io/time-ring/variants/spiral.html?bare=1&noscan=1
```

## Structure

```
index.html                    hub : 6 cartes vers les variantes
shared.css, shared.js         styles et logique partagés (BCDRing namespace)
variants/orrery.html
variants/oscilloscope.html
variants/ripple.html
variants/particles.html
variants/spiral.html
variants/radar.html
build.js                      pipeline d'obfuscation pour dist/
.github/workflows/deploy.yml  déploiement Pages automatique
```
