import { Navigate, Route } from "react-router";
import { Live } from "@/cc/Live";
import { Library } from "@/cc/Library";
import { Clients, Intake } from "@/cc/Intake";
import { Home, Placeholder } from "@/cc/Shell";
import { Styleguide } from "@/cc/Styleguide";
import { SettingsPage } from "@/pages";
import { RecordsPage } from "@/pages/RecordsPage";
export function publicAppRoutes() {
  return <Route path="/" element={<Navigate to="/dashboard" replace />} />;
}
export function signedInAppRoutes() {
  return (
    <>
      <Route path="/records" element={<RecordsPage />} />
      <Route path="/dashboard" element={<Home />} />
      <Route path="/library" element={<Library />} />
      <Route path="/library/:useCaseId" element={<Library />} />
      <Route path="/clients" element={<Clients />} />
      <Route
        path="/clients/:clientId/intake"
        element={<Intake />}
      />
      <Route
        path="/clients/:clientId/live"
        element={<Live />}
      />
      <Route
        path="/clients/:clientId/board"
        element={<Placeholder screen="Work board" />}
      />
      <Route
        path="/clients/:clientId/people"
        element={<Placeholder screen="People map" />}
      />
      <Route path="/styleguide" element={<Styleguide />} />
      <Route path="/settings" element={<SettingsPage />} />
    </>
  );
}
