import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type AuthValue = {
  session: Session | null;
  loading: boolean;
  signInWithGoogle: (redirectTo?: string) => Promise<void>;
  signOut: () => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({children}:{children:ReactNode}) {
  const [session,setSession]=useState<Session|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    if(!supabase){setLoading(false);return;}
    let active=true;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
      setSession(nextSession);
      setLoading(false);
    });
    void supabase.auth.getSession().then(({data,error})=>{
      if(!active)return;
      if(error)setSession(null);
      else setSession(data.session);
    }).catch(()=>{
      if(active)setSession(null);
    }).finally(()=>{
      if(active)setLoading(false);
    });
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);
  const value=useMemo<AuthValue>(()=>({
    session,loading,
    signInWithGoogle:async(redirectTo)=>{
      if(!supabase) throw new Error("Supabase Auth is not configured for this site.");
      const safeRedirect = redirectTo && new URL(redirectTo, window.location.origin).origin === window.location.origin
        ? new URL(redirectTo, window.location.origin).toString()
        : window.location.origin + "/account";
      const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:safeRedirect}});
      if(error) throw error;
    },
    signOut:async()=>{
      if(!supabase) return;
      const {error}=await supabase.auth.signOut();
      if(error) throw error;
    },
  }),[session,loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){
  const value=useContext(AuthContext);
  if(!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
