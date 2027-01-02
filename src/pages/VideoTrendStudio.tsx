import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, Check, Copy, Film, Languages, Play, Sparkles, Video, WandSparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { supabase } from "@/lib/supabase";

type ScenePrompt = { part: number; duration_seconds: number; purpose: string; prompt: string; continuity_out?: string };
type Localization = {
  id: string; pack_id: string; locale: string; title: string; summary: string;
  seo_title: string | null; seo_description: string | null;
  scene_prompts: ScenePrompt[]; instructions: Record<string, unknown>;
  quality_score: number | null; translation_status: string;
};
type Asset = {
  id: string; pack_id: string; asset_type: string; external_url: string | null;
  mime_type: string | null; license_type: string; attribution: string | null;
  license_verified_at: string | null; status: string;
};
type Pack = {
  id: string; slug: string; trend_summary: string; published_at: string | null;
  localizations: Localization[]; assets: Asset[];
};

const localeName: Record<string, string> = { en: "English", hi: "हिन्दी" };
const safeAssetUrl = (value: string | null) => {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
};

export default function VideoTrendStudio() {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [locale, setLocale] = useState("en");
  const [copied, setCopied] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) {
        if (active) { setUnavailable(true); setLoading(false); }
        return;
      }
      try {
        const { data: packRows, error: packError } = await supabase
          .from("video_trend_packs")
          .select("id,slug,trend_summary,published_at")
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(30);
        if (packError) throw packError;
        const ids = (packRows || []).map((row: { id: string }) => row.id);
        if (!ids.length) {
          if (active) { setPacks([]); setLoading(false); }
          return;
        }
        const [{ data: localeRows, error: localeError }, { data: assetRows, error: assetError }] = await Promise.all([
          supabase.from("video_trend_pack_localizations")
            .select("id,pack_id,locale,title,summary,seo_title,seo_description,scene_prompts,instructions,quality_score,translation_status")
            .in("pack_id", ids).eq("translation_status", "published"),
          supabase.from("video_trend_assets")
            .select("id,pack_id,asset_type,external_url,mime_type,license_type,attribution,license_verified_at,status")
            .in("pack_id", ids).eq("status", "published"),
        ]);
        if (localeError) throw localeError;
        if (assetError) throw assetError;
        const localizations = (localeRows || []) as unknown as Localization[];
        const assets = (assetRows || []) as unknown as Asset[];
        const result = (packRows || []).map((pack: { id: string; slug: string; trend_summary: string; published_at: string | null }) => ({
          ...pack,
          localizations: localizations.filter(item => item.pack_id === pack.id),
          assets: assets.filter(item => item.pack_id === pack.id && Boolean(item.license_verified_at)),
        })).filter(pack => pack.localizations.length > 0) as Pack[];
        if (active) { setPacks(result); setUnavailable(false); }
      } catch {
        if (active) { setUnavailable(true); setError("The Video Trend Studio is being prepared. Published packs will appear here after the secure content pipeline is enabled."); }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const availableLocales = useMemo(() => Array.from(new Set(packs.flatMap(pack => pack.localizations.map(item => item.locale)))), [packs]);
  const visiblePacks = useMemo(() => packs.map(pack => ({ ...pack, activeLocale: pack.localizations.find(item => item.locale === locale) || pack.localizations[0] })).filter(pack => pack.activeLocale), [packs, locale]);

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(current => current === key ? "" : current), 1800);
    } catch {
      setCopied("");
    }
  }

  return <main id="main-content" className="mx-auto min-h-[65vh] max-w-7xl px-4 py-10 sm:py-14">
    <SEO title="AI Video Trend Studio | Anjal AI" description="Explore original scene-wise AI video prompts, creative workflows and verified supporting assets."/>
    <section className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-10 text-white sm:px-10 sm:py-14">
      <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full bg-teal/25 blur-3xl"/>
      <div className="relative max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-teal-200/10 px-3 py-1.5 text-xs font-semibold text-teal-100"><Sparkles className="h-3.5 w-3.5"/> ANJAL AI CREATION STUDIO</span>
        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight sm:text-5xl">AI Video Trend Studio</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">Turn creative trends into a complete video workflow: scene-by-scene prompts, continuity guidance, editing steps and supporting assets with clear licence information.</p>
        <div className="mt-7 flex flex-wrap gap-3 text-xs font-semibold text-white/75">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><Film className="h-4 w-4 text-teal-200"/> Scene-wise prompts</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><Languages className="h-4 w-4 text-teal-200"/> Multilingual packs</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><ArrowDownToLine className="h-4 w-4 text-teal-200"/> Verified assets</span>
        </div>
      </div>
    </section>

    <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-teal">Creation packs</p><h2 className="mt-1 font-display text-2xl font-semibold">Explore video ideas</h2></div>
      <div className="flex items-center gap-2 rounded-full border border-line bg-white p-1 dark:border-line-dark dark:bg-surface-dark">
        {["en", "hi"].filter(code => availableLocales.includes(code) || packs.length === 0).map(code => <button key={code} onClick={() => setLocale(code)} className={`rounded-full px-4 py-2 text-xs font-semibold transition ${locale === code ? "bg-teal text-white" : "text-slate hover:text-teal"}`}>{localeName[code]}</button>)}
      </div>
    </div>

    {loading && <div className="mt-6 grid gap-4 md:grid-cols-2"><div className="h-56 animate-pulse rounded-2xl bg-line/50 dark:bg-white/5"/><div className="h-56 animate-pulse rounded-2xl bg-line/50 dark:bg-white/5"/></div>}
    {!loading && unavailable && <div className="mt-6 rounded-2xl border border-dashed border-line bg-white p-8 text-center dark:border-line-dark dark:bg-surface-dark"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal/10 text-teal"><Video className="h-6 w-6"/></div><h3 className="mt-4 text-lg font-semibold">Studio is getting ready</h3><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate">{error || "The secure publishing pipeline is not connected yet. Only approved packs will be shown here."}</p><p className="mt-4 text-xs text-slate">No unfinished or unlicensed pack is displayed.</p></div>}
    {!loading && !unavailable && visiblePacks.length === 0 && <div className="mt-6 rounded-2xl border border-dashed border-line bg-white p-8 text-center dark:border-line-dark dark:bg-surface-dark"><Sparkles className="mx-auto h-7 w-7 text-teal"/><h3 className="mt-3 text-lg font-semibold">New creation packs are on the way</h3><p className="mt-2 text-sm text-slate">Only published, quality-reviewed packs will appear here.</p></div>}

    <div className="mt-6 grid gap-5 lg:grid-cols-2">
      {visiblePacks.map(pack => {
        const item = pack.activeLocale!;
        const isOpen = expanded === pack.id;
        const allPrompts = item.scene_prompts.map(scene => `PART ${scene.part} — ${scene.purpose}\n${scene.prompt}`).join("\n\n");
        return <article key={pack.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm dark:border-line-dark dark:bg-surface-dark">
          <div className="border-b border-line p-5 dark:border-line-dark">
            <div className="flex items-start justify-between gap-3"><span className="rounded-full bg-teal/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal">Creation pack</span><span className="text-[11px] text-slate">{localeName[item.locale] || item.locale}</span></div>
            <h3 className="mt-3 font-display text-xl font-semibold">{item.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate">{item.summary}</p>
          </div>
          <div className="p-5">
            <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wider text-slate">Scene prompts ({item.scene_prompts.length})</p><button onClick={() => void copy(allPrompts, pack.id + "-all")} className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal hover:underline">{copied === pack.id + "-all" ? <Check className="h-3.5 w-3.5"/> : <Copy className="h-3.5 w-3.5"/>}{copied === pack.id + "-all" ? "Copied" : "Copy all"}</button></div>
            <div className="mt-3 grid gap-2">
              {item.scene_prompts.map(scene => <div key={scene.part} className="rounded-xl border border-line/80 bg-porcelain/70 p-3 dark:border-line-dark dark:bg-ink/40"><div className="flex items-center justify-between gap-2"><div><p className="text-xs font-semibold">Part {scene.part} · {scene.duration_seconds}s</p><p className="mt-0.5 text-[11px] text-slate">{scene.purpose}</p></div><button onClick={() => void copy(scene.prompt, pack.id + "-" + scene.part)} aria-label={`Copy scene ${scene.part} prompt`} className="rounded-lg p-2 text-teal hover:bg-teal/10">{copied === pack.id + "-" + scene.part ? <Check className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}</button></div><p className={`mt-3 whitespace-pre-wrap text-xs leading-5 text-slate ${isOpen ? "" : "line-clamp-3"}`}>{scene.prompt}</p></div>)}
            </div>
            <button onClick={() => setExpanded(isOpen ? null : pack.id)} className="mt-3 text-xs font-semibold text-teal hover:underline">{isOpen ? "Show less" : "Read full prompts"}</button>
            {Object.keys(item.instructions || {}).length > 0 && <div className="mt-5 border-t border-line pt-4 dark:border-line-dark"><p className="text-xs font-bold uppercase tracking-wider text-slate">Step-by-step creation workflow</p><div className="mt-3 grid gap-3">{(["recommended_workflow", "reference_upload", "editing", "audio", "language_note"] as const).map(key => { const value = item.instructions[key]; return typeof value === "string" && value.trim() ? <div key={key} className="rounded-xl bg-porcelain/70 p-3 dark:bg-ink/40"><p className="text-xs font-semibold capitalize">{key.replace(/_/g, " ")}</p><p className="mt-1 text-xs leading-5 text-slate">{value}</p></div> : null; })}</div></div>}
            {pack.assets.filter(asset => safeAssetUrl(asset.external_url) && asset.license_verified_at).length > 0 && <div className="mt-5 border-t border-line pt-4 dark:border-line-dark"><p className="text-xs font-bold uppercase tracking-wider text-slate">Verified supporting assets</p><div className="mt-2 grid gap-2">{pack.assets.filter(asset => safeAssetUrl(asset.external_url) && asset.license_verified_at).map(asset => <a key={asset.id} href={safeAssetUrl(asset.external_url)!} target="_blank" rel="noopener noreferrer" title={asset.license_type} className="flex items-start justify-between gap-3 rounded-xl border border-line px-3 py-3 text-xs hover:border-teal dark:border-line-dark"><span><span className="block font-semibold capitalize text-teal">{asset.asset_type.replace(/_/g, " ")}</span><span className="mt-1 block text-slate">{asset.license_type}{asset.attribution ? ` · Credit: ${asset.attribution}` : ""}</span></span><span className="inline-flex shrink-0 items-center gap-1 text-teal"><ArrowDownToLine className="h-3.5 w-3.5"/>Open asset</span></a>)}</div><p className="mt-2 text-[10px] text-slate">Assets open at their source. Check the displayed licence and include the required credit before using them.</p></div>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 dark:border-line-dark"><span className="inline-flex items-center gap-1.5 text-[11px] text-slate"><WandSparkles className="h-3.5 w-3.5 text-teal"/> Original creation workflow</span><Link to="/prompts" className="inline-flex items-center gap-1 text-xs font-semibold text-teal hover:underline">More prompts <Play className="h-3 w-3"/></Link></div>
          </div>
        </article>;
      })}
    </div>
  </main>;
}
