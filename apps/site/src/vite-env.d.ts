/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" envia os acessos tambem no desenvolvimento local (precisa de /api/track no ar). */
  readonly VITE_TRACK_IN_DEV?: string;
}
