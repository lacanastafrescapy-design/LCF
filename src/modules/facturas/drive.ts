/**
 * Sube el PDF de una factura al Google Drive del dueño, desde el navegador.
 * Usa Google Identity Services con el permiso drive.file (la app solo ve lo que ella crea)
 * y la carpeta "LCF Facturas". Gratis: no pasa por ningún servidor nuestro.
 */
export const CARPETA_DRIVE = "LCF Facturas";
const PERMISO = "https://www.googleapis.com/auth/drive.file";

type ClienteToken = {
  requestAccessToken: (o?: { prompt?: string }) => void;
  callback: (r: { access_token?: string; error?: string; expires_in?: number }) => void;
};
type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (o: {
        client_id: string;
        scope: string;
        callback: ClienteToken["callback"];
        error_callback?: (e: { type?: string; message?: string }) => void;
      }) => ClienteToken;
    };
  };
};

let token: { valor: string; vence: number } | null = null;

function cargarScript(): Promise<Google> {
  const g = (window as unknown as { google?: Google }).google;
  if (g?.accounts?.oauth2) return Promise.resolve(g);
  return new Promise((resolver, rechazar) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolver((window as unknown as { google: Google }).google);
    s.onerror = () => rechazar(new Error("No cargó el inicio de sesión de Google."));
    document.head.appendChild(s);
  });
}

async function pedirToken(clientId: string): Promise<string> {
  if (token && token.vence > Date.now() + 60_000) return token.valor;
  const google = await cargarScript();
  return new Promise((resolver, rechazar) => {
    const cliente = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: PERMISO,
      callback: (r) => {
        if (!r.access_token) {
          rechazar(new Error("Google no dio permiso para guardar en Drive."));
          return;
        }
        token = { valor: r.access_token, vence: Date.now() + (r.expires_in ?? 3000) * 1000 };
        resolver(r.access_token);
      },
      error_callback: (e) =>
        rechazar(
          new Error(
            e.type === "popup_closed" ? "Se cerró la ventana de Google." : "Google no respondió.",
          ),
        ),
    });
    cliente.requestAccessToken({ prompt: "" });
  });
}

async function api<T>(acceso: string, url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${acceso}` },
  });
  if (!r.ok) throw new Error(`Drive respondió ${r.status}.`);
  return (await r.json()) as T;
}

async function carpeta(acceso: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${CARPETA_DRIVE}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const lista = await api<{ files: { id: string }[] }>(
    acceso,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`,
  );
  if (lista.files[0]) return lista.files[0].id;
  const nueva = await api<{ id: string }>(acceso, "https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: CARPETA_DRIVE, mimeType: "application/vnd.google-apps.folder" }),
  });
  return nueva.id;
}

/** Sube el PDF con su nombre ("08.12 COME CONMIGO.pdf") y devuelve el id y el enlace. */
export async function subirPdfADrive(
  clientId: string,
  pdf: Blob,
  nombre: string,
): Promise<{ id: string; enlace: string }> {
  const acceso = await pedirToken(clientId);
  const padre = await carpeta(acceso);
  const cuerpo = new FormData();
  cuerpo.append(
    "metadata",
    new Blob([JSON.stringify({ name: nombre, parents: [padre], mimeType: "application/pdf" })], {
      type: "application/json",
    }),
  );
  cuerpo.append("file", pdf, nombre);
  const archivo = await api<{ id: string; webViewLink: string }>(
    acceso,
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    { method: "POST", body: cuerpo },
  );
  return { id: archivo.id, enlace: archivo.webViewLink };
}
