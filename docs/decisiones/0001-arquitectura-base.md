# 0001 · Arquitectura base

- Fecha: 2026-12-05
- Estado: aceptada

## Decisión

Aplicación web propia (Next.js + TypeScript) sobre PostgreSQL en Supabase, publicada en Netlify
(reemplazado por Cloudflare Workers, ver 0003).
Google Workspace (Calendar, Gmail, Drive, Sheets) solo como integración y salida de reportes, nunca
como base de datos. Sin Apps Script por ahora. Costo cero: únicamente planes gratuitos; el único
gasto del proyecto es Claude.

## Motivos

- Integridad: restricciones únicas, claves foráneas y transacciones evitan duplicados y datos huérfanos.
- Trazabilidad: auditoría inmutable por trigger en la base.
- Permisos por rol aplicados en la base (RLS), no solo en la pantalla.
- Pruebas automatizadas y revisión por pull request.

## Consecuencias

- El plan gratuito de Supabase no tiene respaldos: el respaldo diario propio (GitHub Actions a Google
  Drive) es obligatorio antes de cargar datos reales.
- El proyecto gratuito se pausa tras 7 días sin uso; el uso diario lo evita.
- Netlify gratuito: unas 20 publicaciones a producción por mes; se publica por tandas.
- El documento completo de la etapa 1 está en el proyecto de Claude ("LCF OS · Etapa 1").
