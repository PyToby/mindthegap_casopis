/// <reference types="astro/client" />
import type { SessionUser } from './lib/auth';

declare module '*.html?raw' {
  const content: string;
  export default content;
}

declare global {
  namespace App {
    interface Locals {
      user: SessionUser | null;
      clientIp: string;
    }
  }
}

export {};
