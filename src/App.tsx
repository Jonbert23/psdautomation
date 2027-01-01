import { Suspense } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  type Location,
} from "react-router-dom";
import { page } from "./lib/lazyPage";
import { LicenseProvider } from "./lib/LicenseContext";
import { UnsavedProvider } from "./lib/unsaved";
import { FeedbackProvider } from "./components/kit";
import { LicenseGate } from "./components/LicenseGate";
import { AppShell } from "./layout/AppShell";

// Each page's code loads the first time it is opened (AppShell shows a skeleton meanwhile).
const DashboardPage = page(() => import("./pages/Dashboard"), "DashboardPage");
const ProfilesPage = page(() => import("./pages/Profiles"), "ProfilesPage");
const ProfileEditorPage = page(
  () => import("./pages/ProfileEditor"),
  "ProfileEditorPage",
);
const OrdersPage = page(() => import("./pages/Orders"), "OrdersPage");
const DesignsPage = page(() => import("./pages/Designs"), "DesignsPage");
const TemplatesPage = page(() => import("./pages/Templates"), "TemplatesPage");
const ImportDesignsPage = page(
  () => import("./pages/ImportDesigns"),
  "ImportDesignsPage",
);
const PublishLibraryPage = page(
  () => import("./pages/PublishLibrary"),
  "PublishLibraryPage",
);
const AssetReviewPage = page(
  () => import("./pages/AssetReview"),
  "AssetReviewPage",
);
const ManageAssetsPage = page(
  () => import("./pages/ManageAssets"),
  "ManageAssetsPage",
);
const ReelsPage = page(() => import("./pages/Reels"), "ReelsPage");
const ReelEditorPage = page(() => import("./pages/ReelEditor"), "ReelEditorPage");
const StudioPage = page(() => import("./pages/Studio"), "StudioPage");
const OrderEditorPage = page(
  () => import("./pages/OrderEditor"),
  "OrderEditorPage",
);
const OrderModal = page(
  () => import("./components/order/OrderModalRoute"),
  "OrderModalRoute",
);
const JobsPage = page(() => import("./pages/Jobs"), "JobsPage");
const SupportPage = page(() => import("./pages/Support"), "SupportPage");
const SettingsPage = page(() => import("./pages/Settings"), "SettingsPage");
const UserProfilePage = page(
  () => import("./pages/UserProfile"),
  "UserProfilePage",
);

/** Old route names (before the Layouts / Orders / Runs wording) keep working. */
function LegacyLayout() {
  const { id } = useParams();
  return <Navigate to={id ? `/layouts/${id}` : "/layouts"} replace />;
}

/** An order opened directly (no page behind it) shows over the Orders list. */
function OrdersWithOrder() {
  return (
    <>
      <OrdersPage />
      <Suspense fallback={null}>
        <OrderModal />
      </Suspense>
    </>
  );
}

/**
 * Orders open as a dialog over the page you're on: navigate to "/orders/new" or "/orders/<id>" with
 * `state: { background: location }` and that page stays drawn underneath (React Router's background location).
 * Without it (direct links, Studio, reloads) the dialog draws over the Orders list.
 * The full-page editor lives at "/orders/new/full" and "/orders/<id>/full".
 */
function AppRoutes() {
  const location = useLocation();
  const background = (location.state as { background?: Location } | null)
    ?.background;
  return (
    <>
      <Routes location={background ?? location}>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/layouts" element={<ProfilesPage />} />
          <Route path="/layouts/new" element={<ProfileEditorPage />} />
          <Route path="/layouts/:id" element={<ProfileEditorPage />} />
          <Route path="/designs" element={<DesignsPage />} />
          <Route path="/projects" element={<DesignsPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/designs/:id" element={<StudioPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/new" element={<OrdersWithOrder />} />
          <Route path="/orders/:id" element={<OrdersWithOrder />} />
          <Route path="/orders/new/full" element={<OrderEditorPage />} />
          <Route path="/orders/:id/full" element={<OrderEditorPage />} />
          <Route path="/runs" element={<JobsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/account" element={<UserProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/import" element={<ImportDesignsPage />} />
          <Route path="/review" element={<AssetReviewPage />} />
          <Route path="/assets" element={<ManageAssetsPage />} />
          <Route path="/reels" element={<ReelsPage />} />
          <Route path="/reels/:id" element={<ReelEditorPage />} />
          <Route path="/publish" element={<PublishLibraryPage />} />
          <Route path="/profiles" element={<LegacyLayout />} />
          <Route path="/profiles/:id" element={<LegacyLayout />} />
          <Route path="/jobs" element={<Navigate to="/runs" replace />} />
          <Route path="/profile" element={<Navigate to="/account" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      {background ? (
        <Routes>
          <Route
            path="/orders/new"
            element={
              <Suspense fallback={null}>
                <OrderModal />
              </Suspense>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <Suspense fallback={null}>
                <OrderModal />
              </Suspense>
            }
          />
          <Route path="*" element={null} />
        </Routes>
      ) : null}
    </>
  );
}

export default function App() {
  return (
    <FeedbackProvider>
      <UnsavedProvider>
        <LicenseProvider>
          <LicenseGate>
            <AppRoutes />
          </LicenseGate>
        </LicenseProvider>
      </UnsavedProvider>
    </FeedbackProvider>
  );
}
