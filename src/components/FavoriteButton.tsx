import { useState } from "react";
import { Bookmark } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { usePersonalization } from "@/hooks/usePersonalization";

export function FavoriteButton({toolSlug}:{toolSlug:string}) {
  const {session}=useAuth();
  const {favorites,toggleFavorite,available}=usePersonalization();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  if(!session)return <Link to="/account" className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal dark:border-line-dark"><Bookmark className="h-4 w-4"/> Sign in to save</Link>;
  const saved=favorites.includes(toolSlug);
  async function toggle(){
    setBusy(true);setMessage("");
    try{await toggleFavorite(toolSlug);}catch{setMessage(available?"Could not save this tool. Check your connection and try again.":"Saved tools are temporarily unavailable. Please try again later.");}
    finally{setBusy(false);}
  }
  return <div><button type="button" disabled={busy||!available} onClick={toggle} className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal disabled:opacity-50 dark:border-line-dark"><Bookmark className={"h-4 w-4 "+(saved?"fill-current text-teal":"")}/>{saved?"Saved to My AI":"Save tool"}</button>{message&&<p className="mt-1 text-xs text-slate">{message}</p>}</div>;
}
