import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { LicenseProvider } from "./lib/LicenseContext";
import { UnsavedProvider } from "./lib/unsaved";
import { FeedbackProvider } from "./components/kit";
import { LicenseGate } from "./components/LicenseGate";
import { AppShell } from "./layout/AppShell";
import { DashboardPage } from "./pages/Dashboard";
import { ProfilesPage } from "./pages/Profiles";
import { ProfileEditorPage } from "./pages/ProfileEditor";
import { OrdersPage } from "./pages/Orders";
import { DesignsPage } from "./pages/Designs";
import { ImportDesignsPage } from "./pages/ImportDesigns";
import { PublishLibraryPage } from "./pages/PublishLibrary";
import { StudioPage } from "./pages/Studio";
import { OrderEditorPage } from "./pages/OrderEditor";
import { JobsPage } from "./pages/Jobs";
import { SupportPage } from "./pages/Support";
import { SettingsPage } from "./pages/Settings";
import { UserProfilePage } from "./pages/UserProfile";

/** Old route names (before the Layouts / Orders / Runs wording) keep working. */
function LegacyLayout() {
  const { id } = useParams();
  return <Navigate to={id ? `/layouts/${id}` : "/layouts"} replace />;
}

export default function App() {
  return (
    <FeedbackProvider>
      <UnsavedProvider>
        <LicenseProvider>
          <LicenseGate>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/layouts" element={<ProfilesPage />} />
                <Route path="/layouts/new" element={<ProfileEditorPage />} />
                <Route path="/layouts/:id" element={<ProfileEditorPage />} />
                <Route path="/designs" element={<DesignsPage />} />
                <Route path="/designs/:id" element={<StudioPage />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/new" element={<OrderEditorPage />} />
                <Route path="/orders/:id" element={<OrderEditorPage />} />
                <Route path="/runs" element={<JobsPage />} />
                <Route path="/support" element={<SupportPage />} />
                <Route path="/account" element={<UserProfilePage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/import" element={<ImportDesignsPage />} />
                <Route path="/publish" element={<PublishLibraryPage />} />
                <Route path="/profiles" element={<LegacyLayout />} />
                <Route path="/profiles/:id" element={<LegacyLayout />} />
                <Route path="/jobs" element={<Navigate to="/runs" replace />} />
                <Route path="/profile" element={<Navigate to="/account" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </LicenseGate>
        </LicenseProvider>
      </UnsavedProvider>
    </FeedbackProvider>
  );
}
