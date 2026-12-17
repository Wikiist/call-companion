import "./shim";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import { Toaster } from "sonner";
import "../src/index.css";
import { Board } from "../src/cc/Board";
import { Clients, Intake } from "../src/cc/Intake";
import { Library } from "../src/cc/Library";
import { Stages } from "../src/cc/Stages";
import { Live } from "../src/cc/Live";
import { People } from "../src/cc/People";
import { Home, Shell } from "../src/cc/Shell";
import { Styleguide } from "../src/cc/Styleguide";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Toaster position="bottom-center" duration={3000} />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/stages" element={<Stages />} />
          <Route path="/library/:useCaseId" element={<Library />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/:clientId/intake" element={<Intake />} />
          <Route path="/clients/:clientId/live" element={<Live />} />
          <Route path="/clients/:clientId/board" element={<Board />} />
          <Route path="/clients/:clientId/people" element={<People />} />
          <Route path="/styleguide" element={<Styleguide />} />
        </Route>
      </Routes>
    </MemoryRouter>
  </StrictMode>,
);
