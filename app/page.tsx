"use client";

import dynamic from "next/dynamic";

// El componente usa APIs del navegador (webcam, WASM); se carga solo en cliente.
const SquatJudge = dynamic(() => import("@/components/SquatJudge"), { ssr: false });

export default function Page() {
  return (
    <main className="wrap">
      <header className="head">
        <h1 className="title">Juez automático de sentadillas</h1>
        <p className="subtitle">
          Cuenta las repeticiones en tiempo real y avisa en verde si la repetición es
          válida o en rojo indicando por qué no cuenta.
        </p>
      </header>
      <SquatJudge />
    </main>
  );
}
