/// <reference types="vite/client" />

type ReelEngine = import('./engine/ReelEngine').ReelEngine; // eslint-disable-line @typescript-eslint/consistent-type-imports -- ambient file: a top-level import would turn it into a module

interface Window {
  /** Dev-only handle for console debugging and automated checks. */
  __REEL_ENGINE__?: ReelEngine;
}
