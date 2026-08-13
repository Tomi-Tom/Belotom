/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Chemin du canal Socket.IO ; voir `lib/socket.ts`. */
  readonly VITE_SOCKET_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
