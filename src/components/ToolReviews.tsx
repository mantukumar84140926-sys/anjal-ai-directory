import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MessageSquareText, Star, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

type Review={id:string;display_name:string;rating:number;review_text:string;status:string;created_at:string};
export function ToolReviews({toolSlug}:{toolSlug:string}) {
  const {session}=useAuth();
  const [reviews,setReviews]=useState<Review[]>([]);
  const [ownReview,setOwnReview]=useState<Review|null>(null);
  const [loading,setLoading]=useState(Boolean(supabase));
  const [name,setName]=useState(String(session?.user.user_metadata?.full_name||""));
  const [rating,setRating]=useState(5);
  const [body,setBody]=useState("");
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [tableAvailable,setTableAvailable]=useState(true);
  const [loadMessage,setLoadMessage]=useState("");

  async function load(){
    setLoading(true);
    if(!supabase){setLoading(false);setTableAvailable(false);setLoadMessage("Community reviews are unavailable because the database is not configured.");return;}
    try{
      const publicRequest=supabase.from("tool_reviews").select("id,display_name,rating,review_text,status,created_at").eq("tool_slug",toolSlug).eq("status","approved").order("created_at",{ascending:false}).limit(30);
      const ownRequest=session
        ?supabase.from("tool_reviews").select("id,display_name,rating,review_text,status,created_at").eq("tool_slug",toolSlug).eq("user_id",session.user.id).maybeSingle()
        :Promise.resolve({data:null,error:null});
      const [publicResult,ownResult]=await Promise.all([publicRequest,ownRequest]);
      const error=publicResult.error||ownResult.error;
      if(error){
        const migrationMissing=error.code==="42P01"||error.code==="PGRST205";
        setTableAvailable(false);
        setLoadMessage(migrationMissing?"The reviews table is not available through the database API yet. Check the migration and API exposure settings.":"Reviews could not be loaded right now. Please try again later.");
        return;
      }
      setTableAvailable(true);setLoadMessage("");
      setReviews((publicResult.data||[]) as Review[]);
      setOwnReview((ownResult.data||null) as Review|null);
    }catch{
      setTableAvailable(false);
      setLoadMessage("Reviews could not be loaded right now. Please try again later.");
    }finally{
      setLoading(false);
    }
  }
  useEffect(()=>{
    const profileName=String(session?.user.user_metadata?.full_name||"");
    if(profileName)setName(profileName);
    void load();
  },[toolSlug,session?.user.id]);
  const average=useMemo(()=>reviews.length?reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length:0,[reviews]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!supabase||!session||ownReview)return;
    setBusy(true);setStatus("");
    try{
      const {error}=await supabase.from("tool_reviews").insert({user_id:session.user.id,tool_slug:toolSlug,display_name:name.trim(),rating,review_text:body.trim(),status:"pending"});
      if(error){setStatus(error.code==="23505"?"A review already exists for this tool on your account. Refresh to see its moderation status.":"Review could not be submitted. Please try again.");}
      else{setStatus("Thanks! Your review is pending moderation and will appear after approval.");setBody("");await load();}
    }catch{
      setStatus("Review could not be submitted because the connection failed. Please try again.");
    }finally{
      setBusy(false);
    }
  }
  const ownStatus=ownReview?.status;
  const ownMessage=ownStatus==="pending"?"Your review is awaiting moderation.":ownStatus==="approved"?"Your review has been approved and is visible in the community reviews.":ownStatus==="rejected"?"Your review was not approved. If you think this was a mistake, contact the Anjal AI team.":ownStatus? "A review already exists for this tool on your account.": "";

  return <section className="mt-10 border-t border-line pt-8 dark:border-line-dark"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-semibold"><MessageSquareText className="h-5 w-5 text-teal"/> Community reviews</h2><p className="mt-1 text-sm text-slate">Only moderated, approved reviews appear publicly.</p></div><div className="text-right"><p className="text-2xl font-semibold tabular-nums">{reviews.length?average.toFixed(1):"—"}<span className="text-xs text-slate"> / 5</span></p><p className="text-xs text-slate">{reviews.length} approved reviews</p></div></div>
    {!tableAvailable&&<p role="status" className="mt-4 rounded-xl bg-line/40 p-3 text-xs leading-5 text-slate dark:bg-white/5">{loadMessage}</p>}
    {loading&&<p className="mt-4 text-xs text-slate">Loading approved reviews…</p>}
    {reviews.length>0?<div className="mt-5 space-y-3">{reviews.map(review=><article key={review.id} className="rounded-2xl border border-line p-4 dark:border-line-dark"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><UserRound className="h-4 w-4 text-slate"/><strong className="text-sm">{review.display_name}</strong></div><span className="text-xs text-slate">{new Date(review.created_at).toLocaleDateString()}</span></div><div className="mt-2 flex gap-0.5" aria-label={review.rating+" out of 5 stars"}>{Array.from({length:5},(_,index)=><Star key={index} className={"h-3.5 w-3.5 "+(index<review.rating?"fill-amber-400 text-amber-500":"text-slate/30")}/>)}</div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate">{review.review_text}</p></article>)}</div>:<p className="mt-5 rounded-xl bg-line/40 p-4 text-sm text-slate dark:bg-white/5">No approved reviews yet. Be the first to share a useful experience.</p>}
    <div className="mt-6 rounded-2xl border border-line p-5 dark:border-line-dark"><h3 className="font-semibold">Share your experience</h3>{!session?<div className="mt-3"><p className="text-sm text-slate">Sign in with Google to submit one review per tool. New reviews are moderated before publication.</p><Link to="/account" className="mt-3 inline-flex rounded-full bg-teal px-4 py-2.5 text-sm font-semibold text-white">Sign in to review</Link></div>:ownReview?<p role="status" className="mt-3 text-sm text-slate">{ownMessage}</p>:<form onSubmit={submit} className="mt-4 space-y-3"><label className="block text-xs font-semibold text-slate">Display name<input required minLength={2} maxLength={60} value={name} onChange={event=>setName(event.target.value)} className="mt-1 w-full rounded-xl border border-line bg-transparent p-3 text-sm outline-none dark:border-line-dark"/></label><label className="block text-xs font-semibold text-slate">Your rating<select value={rating} onChange={event=>setRating(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-line bg-transparent p-3 text-sm dark:border-line-dark">{[5,4,3,2,1].map(value=><option key={value} value={value}>{value} out of 5</option>)}</select></label><label className="block text-xs font-semibold text-slate">Review<textarea required minLength={20} maxLength={1200} rows={4} value={body} onChange={event=>setBody(event.target.value)} placeholder="What worked well? What should others know?" className="mt-1 w-full rounded-xl border border-line bg-transparent p-3 text-sm outline-none dark:border-line-dark"/></label><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[11px] text-slate">20–1,200 characters · one review per account per tool</p><button disabled={busy||!tableAvailable} className="rounded-xl bg-teal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?"Submitting…":"Submit review"}</button></div>{status&&<p role="status" className="text-xs text-slate">{status}</p>}</form>}</div>
  </section>;
}
