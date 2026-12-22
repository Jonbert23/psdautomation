import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { page } from "./lib/lazyPage";
import { LicenseProvider } from "./lib/LicenseContext";
import { UnsavedProvider } from "./lib/unsaved";
import { FeedbackProvider } from "./components/kit";
import { LicenseGate } from "./components/LicenseGate";
import { AppShell } from "./layout/AppShell";

// Each page's code loads the first time it is opened (AppShell shows a skeleton meanwhile).
const DashboardPage = page(() => import("./pages/Dashboard"), "DashboardPage");
const ProfilesPage = page(() => import("./pages/Profiles"), "ProfilesPage");
const ProfileEditorPage = page(() => import("./pages/ProfileEditor"), "ProfileEditorPage");
const OrdersPage = page(() => import("./pages/Orders"), "OrdersPage");
const DesignsPage = page(() => import("./pages/Designs"), "DesignsPage");
const ImportDesignsPage = page(() => import("./pages/ImportDesigns"), "ImportDesignsPage");
const PublishLibraryPage = page(() => import("./pages/PublishLibrary"), "PublishLibraryPage");
const AssetReviewPage = page(() => import("./pages/AssetReview"), "AssetReviewPage");
const ManageAssetsPage = page(() => import("./pages/ManageAssets"), "ManageAssetsPage");
const StudioPage = page(() => import("./pages/Studio"), "StudioPage");
const OrderEditorPage = page(() => import("./pages/OrderEditor"), "OrderEditorPage");
const JobsPage = page(() => import("./pages/Jobs"), "JobsPage");
const SupportPage = page(() => import("./pages/Support"), "SupportPage");
const SettingsPage = page(() => import("./pages/Settings"), "SettingsPage");
const UserProfilePage = page(() => import("./pages/UserProfile"), "UserProfilePage");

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
                <Route path="/review" element={<AssetReviewPage />} />
                <Route path="/assets" element={<ManageAssetsPage />} />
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
