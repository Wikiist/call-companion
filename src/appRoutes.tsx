import { Navigate, Route } from "react-router";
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
      <Route path="/library" element={<Placeholder screen="Library" />} />
      <Route
        path="/library/:useCaseId"
        element={<Placeholder screen="Library" />}
      />
      <Route path="/clients" element={<Placeholder screen="Clients" />} />
      <Route
        path="/clients/:clientId/intake"
        element={<Placeholder screen="Intake" />}
      />
      <Route
        path="/clients/:clientId/live"
        element={<Placeholder screen="Live call" />}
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
