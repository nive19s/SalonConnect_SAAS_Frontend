/// <reference types="vite/client" />
import type {} from 'temporal-polyfill/types/global';

declare global {
  interface ImportMetaEnv {
    readonly VITE_API_BASE_URL?: string;
  }
}
