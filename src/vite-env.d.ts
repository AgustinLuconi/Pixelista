/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MODEL_BASE64?: string;
}

/** Capacidades que ofrece la página cuando corre dentro de Claude (opcional). */
interface Window {
  claude?: {
    use?: (name: string) => Promise<unknown>;
  };
}
