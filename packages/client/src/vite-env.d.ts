/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Chemin du canal Socket.IO ; voir `lib/socket.ts`. */
  readonly VITE_SOCKET_PATH?: string;
  /** Adresse du serveur temps réel, quand il ne vit pas à la même origine. */
  readonly VITE_SERVER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
