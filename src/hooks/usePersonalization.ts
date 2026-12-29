import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

export function usePersonalization() {
  const {session}=useAuth();
  const userId=session?.user.id;
  const [favorites,setFavorites]=useState<string[]>([]);
  const [preferredCategories,setPreferredCategories]=useState<string[]>([]);
  const [loading,setLoading]=useState(Boolean(userId));
  const [available,setAvailable]=useState(true);

  useEffect(()=>{
    let active=true;
    if(!supabase||!userId){setFavorites([]);setPreferredCategories([]);setAvailable(true);setLoading(false);return;}
    setLoading(true);
    Promise.all([
      supabase.from("tool_favorites").select("tool_slug").eq("user_id",userId),
      supabase.from("user_preferences").select("preferred_categories").eq("user_id",userId).maybeSingle(),
    ]).then(([favoriteResult,preferenceResult])=>{
      if(!active)return;
      if(favoriteResult.error||preferenceResult.error){setAvailable(false);setFavorites([]);setPreferredCategories([]);return;}
      setAvailable(true);
      setFavorites((favoriteResult.data||[]).map(row=>row.tool_slug));
      setPreferredCategories(Array.isArray(preferenceResult.data?.preferred_categories)?preferenceResult.data.preferred_categories:[]);
    }).catch(()=>{
      if(!active)return;
      setAvailable(false);
      setFavorites([]);
      setPreferredCategories([]);
    }).finally(()=>{
      if(active)setLoading(false);
    });
    return ()=>{active=false;};
  },[userId]);

  const toggleFavorite=useCallback(async(slug:string)=>{
    if(!supabase||!userId) throw new Error("Sign in to save AI tools.");
    if(favorites.includes(slug)){
      const {error}=await supabase.from("tool_favorites").delete().eq("user_id",userId).eq("tool_slug",slug);
      if(error)throw error;
      setFavorites(current=>current.filter(value=>value!==slug));
    }else{
      const {error}=await supabase.from("tool_favorites").insert({user_id:userId,tool_slug:slug});
      if(error)throw error;
      setFavorites(current=>[...current,slug]);
    }
  },[favorites,userId]);

  const savePreferredCategories=useCallback(async(values:string[])=>{
    if(!supabase||!userId) throw new Error("Sign in to save preferences.");
    const {error}=await supabase.from("user_preferences").upsert({user_id:userId,preferred_categories:values,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(error)throw error;
    setPreferredCategories(values);
  },[userId]);

  return {favorites,preferredCategories,loading,available,toggleFavorite,savePreferredCategories};
}
