
import React from 'react';
import { VideoMetadata } from '../types';
import { Play, Clock, Globe2, Download, ExternalLink, Loader2 } from 'lucide-react';

interface PreviewCardProps {
  metadata: VideoMetadata;
  onSave: () => void;
  isSaving: boolean;
}

export const PreviewCard: React.FC<PreviewCardProps> = ({ metadata, onSave, isSaving }) => {
  return (
    <div className="w-full max-w-lg px-6 mt-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="relative group overflow-hidden rounded-3xl aspect-video bg-zinc-900 border border-zinc-800">
        {metadata.thumbnailUrl && (
          <img
            src={metadata.thumbnailUrl}
            alt=""
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-80"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2 py-0.5 rounded-full bg-blue-500 text-[10px] font-bold uppercase tracking-widest text-white">
              {metadata.source}
            </span>
            {metadata.duration && (
              <span className="flex items-center gap-1 text-[10px] font-medium text-zinc-300">
                <Clock size={10} /> {metadata.duration}
              </span>
            )}
          </div>
          <h2 className="text-lg font-semibold text-white line-clamp-2 leading-tight">
            {metadata.title}
          </h2>
        </div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center border border-white/20">
          <Play fill="white" className="text-white ml-1" />
        </div>
      </div>

      <button
        onClick={onSave}
        disabled={isSaving}
        className="w-full mt-6 py-4 bg-white text-black rounded-2xl font-bold flex items-center justify-center gap-3 active:scale-[0.98] transition-all disabled:opacity-50 disabled:scale-100"
      >
        {isSaving ? (
          <>
            <Loader2 className="animate-spin" size={20} />
            Saving to Phone...
          </>
        ) : (
          <>
            <Download size={20} />
            Save to Phone
          </>
        )}
      </button>

      <a
        href={metadata.downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full mt-3 py-3 text-zinc-400 hover:text-white text-sm flex items-center justify-center gap-2 transition-colors"
      >
        <ExternalLink size={16} />
        Open media link
      </a>
      
      <div className="mt-6 flex items-center justify-between px-2">
        <div className="text-zinc-400 text-[10px] flex items-center gap-1 uppercase tracking-widest font-bold">
          <Globe2 size={12} /> Public media URL found
        </div>
      </div>
    </div>
  );
};
