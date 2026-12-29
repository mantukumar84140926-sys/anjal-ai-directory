import { useMemo, useState } from "react";
import { Bookmark, Check, LogOut, Sparkles, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/context/AuthContext";
import { usePersonalization } from "@/hooks/usePersonalization";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { categories } from "@/data/categories";

export default function Account() {
  const {session,loading:authLoading,signInWithGoogle,signOut}=useAuth();
  const {favorites,preferredCategories,loading,available,toggleFavorite,savePreferredCategories}=usePersonalization();
  const {tools}=useDirectoryTools();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const savedTools=useMemo(()=>tools.filter(tool=>favorites.includes(tool.slug)),[tools,favorites]);
  const recommendations=useMemo(()=>preferredCategories.length?tools.filter(tool=>tool.categories.some(category=>preferredCategories.includes(category))).filter(tool=>!favorites.includes(tool.slug)).slice(0,12):[],[tools,preferredCategories,favorites]);

  async function toggleCategory(slug:string){
    const next=preferredCategories.includes(slug)?preferredCategories.filter(value=>value!==slug):[...preferredCategories,slug];
    setBusy(true);setMessage("");
    try{await savePreferredCategories(next);}catch{setMessage("Personal preferences are waiting for the account database migration.");}
    finally{setBusy(false);}
  }
  async function handleGoogle(){
    setBusy(true);setMessage("");
    try{await signInWithGoogle();}catch(error){setMessage(error instanceof Error?error.message:"Google sign-in could not start. Check the Supabase Google provider and redirect URL settings.");}
    finally{setBusy(false);}
  }
  async function handleSignOut(){
    setBusy(true);try{await signOut();}catch{setMessage("Could not sign out. Please try again.");}finally{setBusy(false);}
  }

  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:py-14"><SEO title="My AI — Saved Tools & Personal Recommendations | Anjal AI" description="Save AI tools and set your interests to get a more personal AI discovery experience on Anjal AI." canonical={window.location.origin+"/account"} noindex/>
    <div className="max-w-3xl"><div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-xs font-semibold text-teal"><UserRound className="h-3.5 w-3.5"/> YOUR DISCOVERY SPACE</div><h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">My AI</h1><p className="mt-4 text-base leading-7 text-slate">Save useful tools and choose the categories you care about. Your saved list and interests stay attached to your account.</p></div>
    {authLoading?<p className="mt-8 text-sm text-slate">Checking your account…</p>:!session?<section className="mt-8 max-w-xl rounded-2xl border border-line bg-white p-6 dark:border-line-dark dark:bg-surface-dark"><h2 className="text-xl font-semibold">Sign in to personalize Anjal</h2><p className="mt-2 text-sm leading-6 text-slate">Use Google to save tools, manage interests and submit moderated community reviews.</p><button type="button" disabled={busy} onClick={handleGoogle} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal px-5 py-3 font-semibold text-white disabled:opacity-50">{busy?"Opening Google…":"Continue with Google"}</button><p className="mt-3 text-xs leading-5 text-slate">Google sign-in must be enabled in the connected Supabase project, with this site's /account URL in the Auth redirect allowlist.</p>{message&&<p role="status" className="mt-3 text-xs text-slate">{message}</p>}</section>:<>
      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><div className="flex items-center gap-3"><div className="rounded-full bg-teal/10 p-3 text-teal"><UserRound className="h-5 w-5"/></div><div><p className="font-semibold">{session.user.user_metadata?.full_name||"Anjal AI member"}</p><p className="text-xs text-slate">{session.user.email}</p></div></div><button type="button" disabled={busy} onClick={handleSignOut} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold dark:border-line-dark"><LogOut className="h-4 w-4"/> Sign out</button></section>
      {!available&&<p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-xs leading-5 text-amber-800 dark:text-amber-200">The personalization database migration has not been applied yet. Sign-in can work once Google OAuth is configured; saved tools and preferences will activate after the schema is installed.</p>}
      <section className="mt-8"><div><h2 className="text-2xl font-semibold">Your interests</h2><p className="mt-1 text-sm text-slate">Choose categories to shape your recommendations.</p></div><div className="mt-4 flex flex-wrap gap-2">{categories.map(category=><button key={category.slug} type="button" disabled={busy||!available} onClick={()=>toggleCategory(category.slug)} className={"inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium disabled:opacity-50 "+(preferredCategories.includes(category.slug)?"bg-teal text-white":"border border-line text-slate dark:border-line-dark")}>{preferredCategories.includes(category.slug)&&<Check className="h-3.5 w-3.5"/>}{category.name}</button>)}</div></section>
      <section className="mt-9"><div className="flex items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-2xl font-semibold"><Bookmark className="h-5 w-5 text-teal"/> Saved tools</h2><p className="mt-1 text-sm text-slate">{favorites.length} tools saved</p></div><Link to="/finder" className="text-sm font-semibold text-teal">Find tools</Link></div>{loading?<p className="mt-4 text-sm text-slate">Loading saved tools…</p>:savedTools.length?<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{savedTools.map(tool=><article key={tool.id} className="rounded-2xl border border-line bg-white p-4 dark:border-line-dark dark:bg-surface-dark"><h3 className="font-semibold">{tool.name}</h3><p className="mt-1 text-xs text-slate">{tool.categories[0]}</p><div className="mt-3 flex items-center justify-between"><Link to={"/tool/"+tool.slug} className="text-sm font-semibold text-teal">View tool</Link><button type="button" onClick={()=>toggleFavorite(tool.slug).catch(()=>setMessage("Could not remove this saved tool."))} className="text-xs text-slate hover:text-rose-600">Remove</button></div></article>)}</div>:<p className="mt-4 rounded-xl bg-line/40 p-4 text-sm text-slate dark:bg-white/5">You haven't saved any tools yet. Open a tool profile and tap “Save tool”.</p>}</section>
      <section className="mt-9"><h2 className="flex items-center gap-2 text-2xl font-semibold"><Sparkles className="h-5 w-5 text-teal"/> Recommended for you</h2><p className="mt-1 text-sm text-slate">Suggestions from the categories you selected, using Anjal's current directory listings.</p>{recommendations.length?<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{recommendations.map(tool=><article key={tool.id} className="rounded-2xl border border-line bg-white p-4 dark:border-line-dark dark:bg-surface-dark"><h3 className="font-semibold">{tool.name}</h3><p className="mt-1 text-xs text-slate">{tool.categories[0]}</p><Link to={"/tool/"+tool.slug} className="mt-3 inline-flex text-sm font-semibold text-teal">Explore</Link></article>)}</div>:<p className="mt-4 rounded-xl bg-line/40 p-4 text-sm text-slate dark:bg-white/5">Choose at least one interest to see recommendations.</p>}</section>
      {message&&<p role="status" className="mt-5 text-xs text-slate">{message}</p>}
    </>}
  </main>;
}
