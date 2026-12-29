import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, RefreshCw, ShieldAlert, X } from "lucide-react";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";

type PendingReview = {
  id: string;
  tool_slug: string;
  display_name: string;
  rating: number;
  review_text: string;
  created_at: string;
};

export default function AdminReviews() {
  const { session, loading: authLoading, signInWithGoogle } = useAuth();
  const [reviews, setReviews] = useState<PendingReview[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !session) return;
    setLoading(true);
    setMessage("");
    const { data, error } = await supabase.functions.invoke("admin-review-moderation", { method: "GET" });
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      setMessage(status === 403 ? "This Google account is not on the Anjal admin allowlist." : status === 503 ? "Admin access is temporarily unavailable. Please contact the site administrator." : "The moderation queue could not be loaded. Please retry.");
    } else {
      setReviews((data?.reviews || []) as PendingReview[]);
    }
    setLoading(false);
  }, [session]);

  useEffect(() => { if (session) void load(); }, [session, load]);

  async function handleAdminSignIn() {
    setSigningIn(true);
    setMessage("");
    try {
      await signInWithGoogle(window.location.origin + "/admin/reviews");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Google sign-in could not start. Please retry.");
      setSigningIn(false);
    }
  }

  async function moderate(id: string, action: "approve" | "reject") {
    if (!supabase) return;
    setBusyId(id);
    setMessage("");
    const { error } = await supabase.functions.invoke("admin-review-moderation", { body: { id, action } });
    if (error) {
      setMessage("That review could not be updated. Refresh the queue and try again.");
    } else {
      setReviews(current => current.filter(review => review.id !== id));
    }
    setBusyId("");
  }

  return <main id="main-content" className="mx-auto min-h-[55vh] max-w-5xl px-4 py-10 sm:py-14">
    <SEO title="Review moderation | Anjal AI" description="Private review moderation for authorized Anjal AI administrators." canonical={window.location.origin + "/admin/reviews"} noindex />
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-teal">Private admin area</p><h1 className="mt-2 font-display text-3xl font-semibold">Review moderation</h1><p className="mt-2 text-sm text-slate">Only pending reviews are shown. Approval and rejection are checked again on the server.</p></div>
      {session && <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold disabled:opacity-50 dark:border-line-dark"><RefreshCw className="h-4 w-4"/> Refresh</button>}
    </div>
    {authLoading ? <p className="mt-8 text-sm text-slate">Checking sign-in…</p> : !session ? <section className="mt-8 rounded-2xl border border-line p-6 dark:border-line-dark"><p className="text-sm text-slate">Sign in with the authorized Anjal administrator Google account. You will return to this page automatically.</p><button type="button" disabled={signingIn} onClick={() => void handleAdminSignIn()} className="mt-4 inline-flex rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{signingIn ? "Opening Google…" : "Continue with Google"}</button>{message && <p role="status" className="mt-3 text-sm text-amber-700 dark:text-amber-200">{message}</p>}<p className="mt-3 text-xs text-slate">Already signed in? <Link to="/admin/reviews" className="font-semibold text-teal">Refresh this page</Link></p></section> : <>
      {message && <p role="status" className="mt-6 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">{message}</p>}
      {loading ? <p className="mt-8 text-sm text-slate">Loading pending reviews…</p> : reviews.length === 0 && !message ? <p className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center text-sm text-slate dark:border-line-dark">No pending reviews.</p> : <div className="mt-6 space-y-4">{reviews.map(review => <article key={review.id} className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{review.display_name}</h2><p className="mt-1 text-xs text-slate">Tool: {review.tool_slug} · {review.rating}/5 · {new Date(review.created_at).toLocaleString()}</p></div><span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">Pending</span></div>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{review.review_text}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" disabled={busyId === review.id} onClick={() => void moderate(review.id, "reject")} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold disabled:opacity-50 dark:border-line-dark"><X className="h-4 w-4"/> Reject</button><button type="button" disabled={busyId === review.id} onClick={() => void moderate(review.id, "approve")} className="inline-flex items-center gap-2 rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Check className="h-4 w-4"/> Approve</button></div>
      </article>)}</div>}
    </>}
    <div className="mt-10 flex items-center gap-4 border-t border-line pt-5 text-xs text-slate dark:border-line-dark"><ShieldAlert className="h-4 w-4"/> This page is not an access boundary. The Edge Function independently validates the signed-in admin email for every request.</div>
  </main>;
}
