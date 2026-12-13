/// <reference types="vite/client" />
import type { SkenaBridge } from '../shared/ipc.js';

declare global {
  interface Window {
    skena?: SkenaBridge;
  }
}

export {};
