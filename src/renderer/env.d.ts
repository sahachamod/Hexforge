/// <reference types="vite/client" />

import type { OmegaAPI } from '../preload/index'

declare global {
  interface Window {
    omega: OmegaAPI
  }
}
