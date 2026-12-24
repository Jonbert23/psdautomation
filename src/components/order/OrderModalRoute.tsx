import { useLocation, useNavigate, useParams, useSearchParams, type Location } from "react-router-dom";
import { OrderDialog } from "./OrderDialog";

/**
 * The order dialog as a route. Two ways in:
 * - From inside the app: navigate("/orders/new" | "/orders/<id>", { state: { background: location } }).
 *   The page you were on stays drawn underneath; closing goes back to it.
 * - Opened directly (Studio's "Use in an order", a run's order link, a reload): drawn over the Orders list;
 *   closing goes to Orders.
 */
export function OrderModalRoute() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const background = (location.state as { background?: Location } | null)?.background;

  function close() {
    // Came from a page in this window: step back to it, so the browser history stays as it was.
    if (background && ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else if (background) navigate(`${background.pathname}${background.search}${background.hash}`, { replace: true, state: background.state });
    else navigate("/orders", { replace: true });
  }

  return (
    <OrderDialog
      id={id}
      params={params}
      onClose={close}
      // A new order keeps its dialog (and the page under it) when its first save gives it an id.
      onCreated={(newId) => navigate(`/orders/${newId}`, { replace: true, state: location.state })}
      onFullScreen={(orderId) => navigate(`/orders/${orderId}/full`, { replace: true })}
      onDetails={(jobId) => navigate(`/runs#${jobId}`)}
    />
  );
}
