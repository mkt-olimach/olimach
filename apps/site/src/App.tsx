import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { SiteLayout } from "./components/SiteLayout";
import { Exam } from "./pages/Exam";
import { Home } from "./pages/Home";
import { Privacy } from "./pages/Privacy";
import { Validate } from "./pages/Validate";
import { ValidateResult } from "./pages/ValidateResult";

// Carregada a parte: so quem abre a apresentacao baixa o gerador de QR code.
const Presentation = lazy(() => import("./pages/Presentation").then((m) => ({ default: m.Presentation })));

export function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/galeria" element={<Navigate to="/#galeria" replace />} />
        <Route path="/prova/:token" element={<Exam />} />
        <Route path="/validar" element={<Validate />} />
        <Route path="/validar/:code" element={<ValidateResult />} />
        <Route
          path="/apresentacao"
          element={
            <Suspense fallback={<p className="p-10 text-muted">Carregando...</p>}>
              <Presentation />
            </Suspense>
          }
        />
        <Route path="/privacidade" element={<Privacy />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  );
}
