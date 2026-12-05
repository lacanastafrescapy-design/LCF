import type { MetadataRoute } from "next";

/** Permite "Agregar a la pantalla de inicio" en el celular, con el logo de la canasta. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "La Canasta Fresca",
    short_name: "Canasta",
    description: "Centro de operaciones de La Canasta Fresca",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#153d1b",
    lang: "es-PY",
    icons: [
      { src: "/marca/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/marca/icono-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
