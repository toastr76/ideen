"use client";

import { useEffect } from "react";
import { registerServiceWorker } from "@/lib/push-client";

/** Registriert /sw.js beim App-Start (Installierbarkeit + Push). */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    void registerServiceWorker();
  }, []);
  return null;
}
