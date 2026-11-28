/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Adresse du salon (le Worker) ; voir `lib/socket.ts`. */
  readonly VITE_CHANNEL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
