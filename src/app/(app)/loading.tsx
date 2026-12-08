/**
 * Se muestra apenas tocás una opción del menú, mientras llegan los datos de la pantalla.
 * El encabezado y el menú quedan fijos; solo esta parte espera.
 */
export default function Cargando() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="flex items-center justify-between gap-3">
        <div className="h-8 w-40 rounded-lg bg-stone-200" />
        <div className="h-10 w-32 rounded-lg bg-stone-200" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 rounded-xl bg-white ring-1 ring-stone-200" />
        <div className="h-24 rounded-xl bg-white ring-1 ring-stone-200" />
      </div>
      <div className="space-y-2">
        <div className="h-5 w-48 rounded bg-stone-200" />
        <div className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-4 py-4">
              <div className="space-y-2">
                <div className="h-4 w-40 rounded bg-stone-200" />
                <div className="h-3 w-24 rounded bg-stone-100" />
              </div>
              <div className="h-4 w-20 rounded bg-stone-200" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
