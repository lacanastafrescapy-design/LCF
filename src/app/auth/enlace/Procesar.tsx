"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { guardarSesionDeEnlace } from "./acciones";

/** Lee la sesión que viene después del "#" del enlace del correo y la guarda. */
export function ProcesarEnlace() {
  const [error, setError] = useState(false);

  useEffect(() => {
    const datos = new URLSearchParams(window.location.hash.slice(1));
    // Borra los tokens de la barra de direcciones y del historial.
    window.history.replaceState(null, "", window.location.pathname);
    const access = datos.get("access_token");
    const refresh = datos.get("refresh_token");
    if (!access || !refresh) {
      window.location.replace("/login?motivo=enlace-vencido");
      return;
    }
    guardarSesionDeEnlace(access, refresh)
      .then(({ ok }) => {
        window.location.replace(ok ? "/cuenta/contrasena" : "/login?motivo=enlace-vencido");
      })
      .catch(() => setError(true));
  }, []);

  if (error) {
    return (
      <p className="text-sm text-red-700">
        No se pudo abrir el enlace.{" "}
        <Link href="/login/recuperar" className="underline">
          Pedí uno nuevo
        </Link>
        .
      </p>
    );
  }
  return <p className="text-sm text-stone-600">Abriendo tu cuenta…</p>;
}
