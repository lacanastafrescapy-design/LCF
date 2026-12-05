// Adaptador de Next.js para Cloudflare Workers (plan gratuito).
// Sin caché incremental en R2: todas las pantallas dependen de la sesión y se generan al momento.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
