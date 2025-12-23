
import React, { useState, useCallback, useRef } from 'react';
import { AppState, VideoMetadata } from './types.ts';
import { LoadingLine } from './components/LoadingLine.tsx';
import { UrlInput } from './components/UrlInput.tsx';
import { PreviewCard } from './components/PreviewCard.tsx';
import { extractCanonicalInfo } from './services/urlParser.ts';
import { fetchVideoMetadata } from './services/geminiService.ts';
import { Smartphone, ShieldCheck, AlertCircle } from 'lucide-react';

const VoidLogo: React.FC = () => (
  <div className="flex items-center justify-center select-none group">
    <div className="flex items-baseline gap-0.5 tracking-[-0.08em] font-black text-4xl sm:text-5xl">
      <span className="text-white">V</span>
      {/* The "O" as a singularity/void */}
      <div className="relative flex items-center justify-center w-[1.1em] h-[1.1em] mx-[-0.05em]">
        <div className="absolute inset-0 rounded-full border-[3px] border-white group-hover:border-blue-500 transition-colors duration-700"></div>
        <div className="w-1/2 h-1/2 rounded-full bg-black shadow-[inset_0_0_15px_rgba(255,255,255,0.1)] group-hover:shadow-[inset_0_0_20px_rgba(59,130,246,0.3)] transition-all duration-700"></div>
        {/* Subtle gravitational pull effect */}
        <div className="absolute inset-[-4px] rounded-full border border-white/5 scale-110 group-hover:scale-125 transition-transform duration-1000"></div>
      </div>
      <span className="text-white">I</span>
      <span className="text-white">D</span>
    </div>
  </div>
);

const App: React.FC = () => {
  const [state, setState] = useState<AppState & { saving: boolean }>({
    loading: false,
    error: null,
    metadata: null,
    lastUrl: '',
    saving: false
  });

  const downloadTriggeredRef = useRef<string | null>(null);
  const debounceRef = useRef<number | null>(null);
  const processingRef = useRef<boolean>(false);

  const handleDownload = useCallback((url: string) => {
    try {
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'void_video.mp4');
      link.setAttribute('target', '_blank'); 
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      console.error("Download trigger failed:", e);
    }
  }, []);

  const saveToPhone = useCallback(async () => {
    if (!state.metadata?.downloadUrl) return;
    
    setState(prev => ({ ...prev, saving: true, error: null }));
    
    try {
      if (navigator.share) {
        await navigator.share({
          title: state.metadata.title || 'Video Download',
          text: `Download video from ${state.metadata.platform}`,
          url: state.metadata.downloadUrl,
        });
        setState(prev => ({ ...prev, saving: false }));
        return;
      }

      const response = await fetch(state.metadata.downloadUrl, { mode: 'cors' });
      if (!response.ok) throw new Error("CORS_BLOCKED");
      
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `void_${state.metadata.id}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
      setState(prev => ({ ...prev, saving: false }));
    } catch (err: any) {
      console.warn("Save to phone primary method failed:", err);
      window.open(state.metadata.downloadUrl, '_blank');
      setState(prev => ({ 
        ...prev, 
        saving: false, 
        error: "Direct link opened. If video plays, long-press it to 'Download Video'." 
      }));
    }
  }, [state.metadata]);

  const processUrl = async (url: string) => {
    if (url === state.lastUrl || processingRef.current || url.length < 10) return;

    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    debounceRef.current = window.setTimeout(async () => {
      processingRef.current = true;
      setState(prev => ({ ...prev, loading: true, error: null, lastUrl: url, metadata: null }));

      const canonical = extractCanonicalInfo(url);
      if (!canonical) {
        setState(prev => ({ 
          ...prev, 
          loading: false, 
          error: "Invalid or unsupported social media link." 
        }));
        processingRef.current = false;
        return;
      }

      try {
        const metadata = await fetchVideoMetadata(url, canonical.id, canonical.platform);
        
        setState(prev => ({ ...prev, loading: false, metadata }));

        if (downloadTriggeredRef.current !== metadata.id) {
          handleDownload(metadata.downloadUrl);
          downloadTriggeredRef.current = metadata.id;
        }

      } catch (err: any) {
        console.error("App Processing Error:", err);
        setState(prev => ({ 
          ...prev, 
          loading: false, 
          error: err.message || "Failed to extract video data. Please check the URL and try again." 
        }));
      } finally {
        processingRef.current = false;
      }
    }, 800);
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col selection:bg-blue-500/30 font-sans overflow-y-auto">
      <LoadingLine active={state.loading || state.saving} />
      
      <header className="shrink-0 pt-16 pb-8 px-8 flex flex-col items-center text-center z-10">
        <VoidLogo />
        <p className="mt-4 text-zinc-500 text-[10px] font-bold uppercase tracking-[0.3em] opacity-60">
          Absorb & Capture
        </p>
      </header>

      <main className={`flex-1 flex flex-col items-center transition-all duration-700 ease-in-out ${state.metadata ? 'justify-start pt-6 pb-12' : 'justify-center -mt-24'}`}>
        <UrlInput onUrlChange={processUrl} disabled={state.loading || state.saving} />
        
        {state.error && (
          <div className="mt-8 mx-6 px-6 py-4 bg-red-500/5 border border-red-500/10 rounded-2xl text-red-400 text-xs font-medium flex items-center gap-3 animate-in zoom-in slide-in-from-top-2 duration-500">
            <AlertCircle size={14} className="shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        {state.metadata && (
          <PreviewCard 
            metadata={state.metadata} 
            onSave={saveToPhone} 
            isSaving={state.saving} 
          />
        )}

        {!state.metadata && !state.error && !state.loading && (
          <div className="mt-16 flex flex-col gap-10 opacity-20 group">
            <div className="flex flex-col items-center gap-6">
              <div className="flex gap-10 items-center">
                <ShieldCheck size={18} className="group-hover:text-blue-500 transition-colors duration-500" />
                <div className="w-1 h-1 bg-zinc-800 rounded-full" />
                <Smartphone size={18} className="group-hover:text-blue-500 transition-colors duration-500" />
              </div>
              <p className="text-[9px] uppercase tracking-[0.4em] font-black">
                Neural Capture Active
              </p>
            </div>
          </div>
        )}
      </main>

      <footer className="shrink-0 p-12 flex justify-center opacity-10 pointer-events-none">
        <div className="text-[8px] font-mono tracking-[0.2em] uppercase flex items-center gap-4">
          <div className="w-1 h-1 bg-blue-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
          VOID CORE // V5.3.0
        </div>
      </footer>
    </div>
  );
};

export default App;
