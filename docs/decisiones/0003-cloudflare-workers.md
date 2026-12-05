# 0003 · Publicación en Cloudflare Workers en lugar de Netlify

- Fecha: 2026-12-05
- Estado: aceptada (reemplaza la parte de hosting de la 0001)

## Contexto

El plan gratuito de Netlify funciona con créditos mensuales (300). La cuenta ya había usado 396 en
diciembre por proyectos anteriores, y Netlify salteó la primera publicación de LCF OS. Cada
publicación a producción cuesta 15 créditos, así que el límite volvería a frenar el trabajo por etapas.

## Decisión

Publicar en Cloudflare Workers (plan gratuito, admite uso comercial) con el adaptador
`@opennextjs/cloudflare`. El dueño eligió esta opción el 05/12/2026.

## Consecuencias

- Sin límite mensual de publicaciones en el plan gratuito; límite de 100.000 pedidos por día, muy por
  encima del uso esperado.
- `proxy.ts` (middleware de Node) es experimental en el adaptador: se verifica en cada publicación.
- Sin caché incremental (R2): todas las pantallas dependen de la sesión.
- Los datos públicos de Supabase viven en `src/lib/config-publica.ts`.
- Comandos: `npm run cf:preview` (prueba local) y `npm run deploy`.
