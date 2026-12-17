# Escuadrón 404: En mi local sí jalaba

Beat 'em up 3D para navegador y celular hecho con Three.js. Sitio estático, sin build.

## Correr local

```bash
python3 -m http.server 8080
```

Abre http://localhost:8080.

## Publicar en GitHub Pages

Settings > Pages > Build and deployment > Source: Deploy from a branch > `main` / `/ (root)`.

## Ranking

Los puntajes se guardan en Supabase (tabla `public.scores`, vistas `leaderboard` y `leaderboard_total`).
La llave publicable de `src/core/Leaderboard.js` solo permite leer el ranking e insertar puntajes; RLS bloquea editar y borrar.
