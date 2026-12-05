---
name: nuevo-modulo
description: Crear un módulo de negocio de LCF OS con la estructura estándar. Usar al empezar un módulo nuevo (clientes, pedidos, cobros, etc.).
---

# Nuevo módulo

Estructura en `src/modules/<modulo>/`:

- `rules.ts` + `rules.test.ts`: reglas puras (sin base ni red), probadas.
- `validation.ts`: esquemas Zod de cada formulario; mensajes en español.
- `queries.ts`: lecturas.
- `actions.ts`: acciones del servidor. Cada una: verifica sesión y permiso, valida con Zod, corre en una transacción con la identidad del usuario (RLS) e incluye clave de idempotencia si crea registros.
- `components/`: componentes propios del módulo.

Pantallas en `src/app/<modulo>/`. Agregá o actualizá el módulo en `src/lib/modulos.ts`.

Pasos: migración (skill `nueva-migracion`) → reglas y pruebas → acciones → pantallas → prueba de punta a punta del flujo principal → `npm run typecheck && npm run lint && npm run test:all`.
