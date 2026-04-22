import { Navigate, useParams } from "react-router-dom";

/** Legacy alias kept for backward-compatible links/bookmarks. */
export default function TenderDetail() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/tenders" replace />;
  return <Navigate to={`/tenders/${id}`} replace />;
}
