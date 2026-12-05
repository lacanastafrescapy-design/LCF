"use client";

import { useActionState } from "react";
import { guardarAjustes, type EstadoAjustes } from "../actions";
import type { Ajustes } from "../queries";
import { DIAS } from "@/modules/clientes/rules";

const REDONDEOS = [
  [1, "Sin redondear"],
  [50, "A Gs. 50"],
  [100, "A Gs. 100"],
  [500, "A Gs. 500"],
  [1000, "A Gs. 1.000"],
] as const;

const campo = "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base";

export function FormularioAjustes({
  ajustes,
  puedeEditar,
}: {
  ajustes: Ajustes;
  puedeEditar: boolean;
}) {
  const [estado, enviar, enviando] = useActionState<EstadoAjustes, FormData>(guardarAjustes, {});
  return (
    <form
      action={enviar}
      className="space-y-5 rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200"
    >
      <fieldset disabled={!puedeEditar || enviando} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Margen sobre el costo del proveedor (%)
            <input
              name="margen_porcentaje"
              inputMode="decimal"
              defaultValue={String(ajustes.margen_porcentaje).replace(".", ",")}
              className={campo}
            />
            <span className="mt-1 block text-xs font-normal text-stone-500">
              Ej.: 25 → si Juanca te cobra Gs. 10.000, sugiere Gs. 12.500.
            </span>
          </label>
          <label className="block text-sm font-medium">
            Redondeo del precio
            <select name="redondeo" defaultValue={ajustes.redondeo} className={campo}>
              {REDONDEOS.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-stone-500">
              Siempre redondea hacia arriba.
            </span>
          </label>
        </div>
        <label className="block text-sm font-medium sm:w-1/2">
          Hora de corte de pedidos
          <input
            name="hora_corte"
            type="time"
            defaultValue={ajustes.hora_corte}
            className={campo}
          />
        </label>
        <div>
          <p className="text-sm font-medium">Días de reparto</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIAS.map(([n, t]) => (
              <label
                key={n}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-stone-300 has-[:checked]:bg-marca-50 has-[:checked]:ring-marca-600"
              >
                <input
                  type="checkbox"
                  name="dias_reparto"
                  value={n}
                  defaultChecked={ajustes.dias_reparto.includes(n)}
                  className="h-4 w-4 accent-marca-700"
                />
                {t}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Los pedidos nuevos proponen el próximo día de reparto según la hora de corte.
          </p>
        </div>
        <label className="block text-sm font-medium">
          Datos para transferir (van al final del detalle que recibe el cliente)
          <textarea
            name="datos_transferencia"
            rows={5}
            defaultValue={ajustes.datos_transferencia ?? ""}
            placeholder={"Banco …\nCuenta …\nTitular …\nRUC/CI …\nAlias …"}
            className={campo}
          />
        </label>
      </fieldset>
      {estado.error ? <p className="text-sm text-red-700">{estado.error}</p> : null}
      {estado.ok ? (
        <p role="status" className="text-sm text-marca-800">
          Ajustes guardados.
        </p>
      ) : null}
      {puedeEditar ? (
        <button
          type="submit"
          disabled={enviando}
          className="rounded-lg bg-marca-700 px-5 py-3 font-medium text-white hover:bg-marca-800 disabled:opacity-60"
        >
          {enviando ? "Guardando…" : "Guardar ajustes"}
        </button>
      ) : (
        <p className="text-sm text-stone-500">Solo el dueño o el socio pueden cambiar esto.</p>
      )}
    </form>
  );
}
